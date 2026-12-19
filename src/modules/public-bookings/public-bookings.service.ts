import crypto from "node:crypto";
import { and, eq, gt, lt, ne } from "drizzle-orm";
import * as z from "zod";
import { db, type DbClient } from "../../db/index.js";
import { EXCLUSION_VIOLATION, isPgError, lockTenantForScheduling } from "../../db/locks.js";
import { availabilityBlocks, bookings, tenants } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import parseWithSchema from "../../utilities/parse-with-schema.js";
import {
	formatLocalDate,
	getDayOfWeek,
	getLocalDate,
	parseLocalDate,
	type LocalDate,
} from "../../utilities/time-zone.js";
import { availabilitiesServices } from "../availabilities/availabilities.service.js";
import type { BookingPolicy } from "../booking-policies/booking-policies.interface.js";
import { bookingPoliciesServices } from "../booking-policies/booking-policies.service.js";
import type { Tenant } from "../tenants/tenants.interface.js";
import { normalizeSlug } from "../tenants/tenants.service.js";
import type {
	CreatePublicBookingPayload,
	PublicAvailabilityDto,
	PublicBookingConfirmationDto,
	PublicSlotDto,
} from "./public-bookings.interface.js";
import { filterAvailableSlots, generateCandidateSlots, type Slot } from "./public-bookings.slots.js";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const SLOT_UNAVAILABLE_MESSAGE =
	"The selected time is no longer available. Please choose another slot.";

const createBookingSchema = z.strictObject({
	customerName: z.string().trim().min(1).max(255),
	customerEmail: z.email().trim().toLowerCase().max(255),
	customerPhone: z
		.string()
		.trim()
		.regex(/^\+?[0-9 ()-]{6,30}$/, { message: "Must be a valid phone number." })
		.nullish()
		.transform((value) => value || null),
	startAt: z.iso
		.datetime({ offset: true, message: "Must be an ISO 8601 date-time, e.g. 2026-12-21T04:00:00Z." })
		.transform((value) => new Date(value)),
});

const availabilityQuerySchema = z.object({
	date: z
		.string({ message: "date query parameter is required (YYYY-MM-DD)." })
		.refine((value) => parseLocalDate(value) !== null, {
			message: "date must be a valid calendar date in YYYY-MM-DD format.",
		}),
});

/** Resolves an ACTIVE tenant by public slug; inactive and unknown slugs both 404. */
const resolveActiveTenant = async (rawSlug: string, client: DbClient = db): Promise<Tenant> => {
	const slug = normalizeSlug(rawSlug ?? "");
	if (!slug) {
		throw AppError.notFound("Business not found.");
	}

	const [tenant] = await client.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);

	if (!tenant || tenant.status !== "ACTIVE") {
		throw AppError.notFound("Business not found.");
	}

	return tenant;
};

/**
 * Scheduling engine: available slots for one local date of one tenant.
 * Pass a transaction holding the tenant lock to get a consistent view for writes.
 */
const computeAvailableSlots = async (
	client: DbClient,
	tenant: Tenant,
	policy: BookingPolicy,
	date: LocalDate,
	now: Date,
): Promise<Slot[]> => {
	// Fast exit for dates entirely outside the bookable window (±2 days covers any timezone).
	const dateAsUtc = Date.UTC(date.year, date.month - 1, date.day);
	if (
		dateAsUtc < now.getTime() - 2 * DAY_MS ||
		dateAsUtc > now.getTime() + (policy.advanceBookingDays + 2) * DAY_MS
	) {
		return [];
	}

	const intervals = await availabilitiesServices.getActiveIntervalsForDay(
		tenant.id,
		getDayOfWeek(date),
		client,
	);

	const candidates = generateCandidateSlots(date, intervals, policy, tenant.timezone);
	if (candidates.length === 0) return [];

	const bufferMs = policy.bufferMinutes * MINUTE_MS;
	const windowStart = new Date(candidates[0]!.startAt.getTime() - bufferMs);
	const windowEnd = new Date(
		Math.max(...candidates.map((slot) => slot.endAt.getTime())) + bufferMs,
	);

	const [activeBookings, blocks] = await Promise.all([
		client
			.select({ startAt: bookings.startAt, endAt: bookings.endAt })
			.from(bookings)
			.where(
				and(
					eq(bookings.tenantId, tenant.id),
					ne(bookings.status, "CANCELLED"),
					lt(bookings.startAt, windowEnd),
					gt(bookings.endAt, windowStart),
				),
			),
		client
			.select({ startAt: availabilityBlocks.startAt, endAt: availabilityBlocks.endAt })
			.from(availabilityBlocks)
			.where(
				and(
					eq(availabilityBlocks.tenantId, tenant.id),
					lt(availabilityBlocks.startAt, windowEnd),
					gt(availabilityBlocks.endAt, windowStart),
				),
			),
	]);

	return filterAvailableSlots(candidates, {
		now,
		policy,
		bookings: activeBookings,
		blocks,
	});
};

const toSlotDto = (slot: Slot): PublicSlotDto => ({
	startAt: slot.startAt.toISOString(),
	endAt: slot.endAt.toISOString(),
	localStartTime: slot.localStartTime,
	localEndTime: slot.localEndTime,
});

const getPublicProfile = async (slug: string) => {
	const tenant = await resolveActiveTenant(slug);
	const [policy, weeklyHours] = await Promise.all([
		bookingPoliciesServices.getOrCreateByTenantId(tenant.id),
		availabilitiesServices.listByTenantId(tenant.id),
	]);

	return {
		name: tenant.name,
		slug: tenant.slug,
		description: tenant.description,
		timezone: tenant.timezone,
		bookingPolicy: {
			slotDurationMinutes: policy.slotDurationMinutes,
			minimumNoticeMinutes: policy.minimumNoticeMinutes,
			advanceBookingDays: policy.advanceBookingDays,
		},
		weeklyHours: weeklyHours
			.filter((interval) => interval.isActive)
			.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
	};
};

const getAvailability = async (
	slug: string,
	query: { date?: unknown },
): Promise<PublicAvailabilityDto> => {
	const { date: rawDate } = parseWithSchema(availabilityQuerySchema, query ?? {});
	const date = parseLocalDate(rawDate)!;

	const tenant = await resolveActiveTenant(slug);
	const policy = await bookingPoliciesServices.getOrCreateByTenantId(tenant.id);
	const slots = await computeAvailableSlots(db, tenant, policy, date, new Date());

	return {
		date: formatLocalDate(date),
		timezone: tenant.timezone,
		slotDurationMinutes: policy.slotDurationMinutes,
		slots: slots.map(toSlotDto),
	};
};

/**
 * Creates a booking for a public customer.
 *
 * Concurrency: the tenant row is locked for the whole transaction, so availability
 * is re-computed against a consistent view and concurrent bookings/blocks for the
 * same tenant are serialized. The booking exclusion constraint is a second line of
 * defence against overlapping active bookings.
 */
const createBooking = async (
	slug: string,
	payload: CreatePublicBookingPayload,
): Promise<PublicBookingConfirmationDto> => {
	const input = parseWithSchema(createBookingSchema, payload);
	const { id: tenantId } = await resolveActiveTenant(slug);

	let booking;
	let tenant: Tenant;
	try {
		({ booking, tenant } = await db.transaction(async (tx) => {
			const lockedTenant = await lockTenantForScheduling(tx, tenantId);
			if (!lockedTenant || lockedTenant.status !== "ACTIVE") {
				throw AppError.notFound("Business not found.");
			}

			const policy = await bookingPoliciesServices.getOrCreateByTenantId(tenantId, tx);
			const localDate = getLocalDate(input.startAt, lockedTenant.timezone);
			const slots = await computeAvailableSlots(tx, lockedTenant, policy, localDate, new Date());

			// The client only chooses a start; duration always comes from the tenant policy.
			const slot = slots.find((candidate) => candidate.startAt.getTime() === input.startAt.getTime());
			if (!slot) {
				throw AppError.conflict(SLOT_UNAVAILABLE_MESSAGE);
			}

			const [created] = await tx
				.insert(bookings)
				.values({
					tenantId,
					reference: crypto.randomBytes(24).toString("base64url"),
					customerName: input.customerName,
					customerEmail: input.customerEmail,
					customerPhone: input.customerPhone,
					startAt: slot.startAt,
					endAt: slot.endAt,
					status: "CONFIRMED",
				})
				.returning();

			if (!created) {
				throw AppError.internal("Failed to create booking.");
			}

			return { booking: created, tenant: lockedTenant };
		}));
	} catch (err) {
		if (isPgError(err, EXCLUSION_VIOLATION)) {
			throw AppError.conflict(SLOT_UNAVAILABLE_MESSAGE);
		}
		throw err;
	}

	return {
		reference: booking.reference,
		status: booking.status,
		customerName: booking.customerName,
		customerEmail: booking.customerEmail,
		customerPhone: booking.customerPhone,
		startAt: booking.startAt.toISOString(),
		endAt: booking.endAt.toISOString(),
		business: {
			name: tenant.name,
			slug: tenant.slug,
			timezone: tenant.timezone,
		},
	};
};

const getBookingByReference = async (
	slug: string,
	rawReference: string,
): Promise<PublicBookingConfirmationDto> => {
	const reference = rawReference?.trim();
	if (!reference || reference.length > 64) {
		throw AppError.notFound("Booking not found.");
	}

	const tenant = await resolveActiveTenant(slug);

	const [booking] = await db
		.select()
		.from(bookings)
		.where(and(eq(bookings.tenantId, tenant.id), eq(bookings.reference, reference)))
		.limit(1);

	if (!booking) {
		throw AppError.notFound("Booking not found.");
	}

	return {
		reference: booking.reference,
		status: booking.status,
		customerName: booking.customerName,
		customerEmail: booking.customerEmail,
		customerPhone: booking.customerPhone,
		startAt: booking.startAt.toISOString(),
		endAt: booking.endAt.toISOString(),
		business: {
			name: tenant.name,
			slug: tenant.slug,
			timezone: tenant.timezone,
		},
	};
};

export const publicBookingsServices = {
	getPublicProfile,
	getAvailability,
	createBooking,
	getBookingByReference,
};
