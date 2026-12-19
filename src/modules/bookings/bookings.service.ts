import { and, asc, count, eq, gt, lt, ne, type SQL } from "drizzle-orm";
import * as z from "zod";
import { db } from "../../db/index.js";
import { EXCLUSION_VIOLATION, isPgError, lockTenantForScheduling } from "../../db/locks.js";
import {
	availabilityBlocks,
	bookings,
	bookingStatusEnum,
} from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import parseWithSchema from "../../utilities/parse-with-schema.js";
import {
	getDayOfWeek,
	getLocalDate,
	parseLocalDate,
	zonedTimeToUtc,
} from "../../utilities/time-zone.js";
import { availabilitiesServices } from "../availabilities/availabilities.service.js";
import { bookingPoliciesServices } from "../booking-policies/booking-policies.service.js";
import {
	generateCandidateSlots,
	type Slot,
	type TimeRange,
} from "../public-bookings/public-bookings.slots.js";
import type { Tenant } from "../tenants/tenants.interface.js";
import type {
	Booking,
	ListBookingsQuery,
	PaginatedBookingsDto,
	RescheduleBookingPayload,
} from "./bookings.interface.js";

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const MAX_LIST_RANGE_DAYS = 400;

const uuidSchema = z.uuid({ message: "Invalid booking id." });

const isoDateTime = z.iso
	.datetime({
		offset: true,
		message: "Must be an ISO 8601 date-time, e.g. 2026-12-21T04:00:00Z.",
	})
	.transform((value) => new Date(value));

const listBookingsQuerySchema = z
	.object({
		date: z
			.string()
			.refine((value) => parseLocalDate(value) !== null, {
				message: "date must be a valid calendar date in YYYY-MM-DD format.",
			})
			.optional(),
		from: isoDateTime.optional(),
		to: isoDateTime.optional(),
		status: z.enum(bookingStatusEnum.enumValues).optional(),
		page: z.coerce.number().int().min(1).default(1),
		limit: z.coerce.number().int().min(1).max(100).default(20),
	})
	.refine((query) => !(query.date && (query.from || query.to)), {
		message: "Cannot combine date with from/to query parameters.",
		path: ["date"],
	})
	.refine((query) => !query.from || !query.to || query.from < query.to, {
		message: "from must be before to.",
		path: ["to"],
	});

const rescheduleBookingSchema = z.strictObject({
	startAt: isoDateTime,
});

/**
 * Pure helper to detect whether a candidate slot conflicts with existing
 * bookings (with buffer) or availability blocks, using half-open [start, end).
 */
export const detectSlotConflict = (
	slot: Pick<Slot, "startAt" | "endAt">,
	options: {
		bufferMinutes: number;
		bookings: TimeRange[];
		blocks: TimeRange[];
	},
): "BOOKING" | "BLOCK" | null => {
	const start = slot.startAt.getTime();
	const end = slot.endAt.getTime();
	const bufferMs = options.bufferMinutes * MINUTE_MS;

	const overlapsBooking = options.bookings.some(
		(existing) =>
			start < existing.endAt.getTime() + bufferMs &&
			end + bufferMs > existing.startAt.getTime(),
	);
	if (overlapsBooking) return "BOOKING";

	const overlapsBlock = options.blocks.some(
		(block) => start < block.endAt.getTime() && end > block.startAt.getTime(),
	);
	if (overlapsBlock) return "BLOCK";

	return null;
};

/**
 * Lists tenant bookings ordered chronologically, supporting filtering by local
 * date (in the tenant's timezone), ISO range [from, to), and booking status.
 */
const listByTenant = async (
	tenant: Pick<Tenant, "id" | "timezone">,
	query: ListBookingsQuery,
): Promise<PaginatedBookingsDto> => {
	const parsed = parseWithSchema(listBookingsQuerySchema, query ?? {});
	const conditions: SQL[] = [eq(bookings.tenantId, tenant.id)];

	if (parsed.status) {
		conditions.push(eq(bookings.status, parsed.status));
	}

	if (parsed.date) {
		const localDate = parseLocalDate(parsed.date)!;
		const dayStart = zonedTimeToUtc(localDate, 0, tenant.timezone);
		const dayEnd = zonedTimeToUtc(localDate, 1440, tenant.timezone);
		conditions.push(lt(bookings.startAt, dayEnd), gt(bookings.endAt, dayStart));
	} else {
		if (parsed.from && parsed.to) {
			if (parsed.to.getTime() - parsed.from.getTime() > MAX_LIST_RANGE_DAYS * DAY_MS) {
				throw AppError.badRequest(
					`The requested range cannot exceed ${MAX_LIST_RANGE_DAYS} days.`,
				);
			}
		}
		if (parsed.from) {
			conditions.push(gt(bookings.endAt, parsed.from));
		}
		if (parsed.to) {
			conditions.push(lt(bookings.startAt, parsed.to));
		}
	}

	const whereClause = and(...conditions);
	const offset = (parsed.page - 1) * parsed.limit;

	const [rows, totalRows] = await Promise.all([
		db
			.select()
			.from(bookings)
			.where(whereClause)
			.orderBy(asc(bookings.startAt))
			.limit(parsed.limit)
			.offset(offset),
		db.select({ total: count() }).from(bookings).where(whereClause),
	]);

	const total = totalRows[0]?.total ?? 0;

	return {
		bookings: rows,
		pagination: {
			page: parsed.page,
			limit: parsed.limit,
			total,
			totalPages: Math.ceil(total / parsed.limit),
		},
	};
};

const getById = async (tenantId: string, bookingId: string): Promise<Booking> => {
	const id = parseWithSchema(uuidSchema, bookingId);

	const [booking] = await db
		.select()
		.from(bookings)
		.where(and(eq(bookings.id, id), eq(bookings.tenantId, tenantId)))
		.limit(1);

	if (!booking) {
		throw AppError.notFound("Booking not found.");
	}

	return booking;
};

/**
 * Reschedules a CONFIRMED booking to a new slot start time.
 *
 * Serializes against concurrent bookings and availability blocks via
 * `lockTenantForScheduling`. Duration is always computed from the tenant's
 * current BookingPolicy and must match a valid working-hours slot; owners may
 * bypass customer minimum-notice and advance-booking limits.
 */
const rescheduleForTenant = async (
	tenantId: string,
	bookingId: string,
	payload: RescheduleBookingPayload,
): Promise<Booking> => {
	const id = parseWithSchema(uuidSchema, bookingId);
	const input = parseWithSchema(rescheduleBookingSchema, payload);
	const now = new Date();

	if (input.startAt <= now) {
		throw AppError.badRequest("Cannot reschedule a booking to a time in the past.");
	}

	try {
		return await db.transaction(async (tx) => {
			const lockedTenant = await lockTenantForScheduling(tx, tenantId);
			if (!lockedTenant) {
				throw AppError.notFound("Tenant not found.");
			}

			const [existing] = await tx
				.select()
				.from(bookings)
				.where(and(eq(bookings.id, id), eq(bookings.tenantId, tenantId)))
				.limit(1);

			if (!existing) {
				throw AppError.notFound("Booking not found.");
			}

			if (existing.status !== "CONFIRMED") {
				throw AppError.conflict(
					`Cannot reschedule a ${existing.status.toLowerCase()} booking.`,
				);
			}

			const policy = await bookingPoliciesServices.getOrCreateByTenantId(tenantId, tx);
			const localDate = getLocalDate(input.startAt, lockedTenant.timezone);
			const intervals = await availabilitiesServices.getActiveIntervalsForDay(
				tenantId,
				getDayOfWeek(localDate),
				tx,
			);

			const candidates = generateCandidateSlots(
				localDate,
				intervals,
				policy,
				lockedTenant.timezone,
			);
			const targetSlot = candidates.find(
				(candidate) => candidate.startAt.getTime() === input.startAt.getTime(),
			);

			if (!targetSlot) {
				throw AppError.conflict(
					"The selected time does not match an available slot in the business schedule.",
				);
			}

			// No-op if moving to the exact same [startAt, endAt)
			if (
				existing.startAt.getTime() === targetSlot.startAt.getTime() &&
				existing.endAt.getTime() === targetSlot.endAt.getTime()
			) {
				return existing;
			}

			const bufferMs = policy.bufferMinutes * MINUTE_MS;
			const windowStart = new Date(targetSlot.startAt.getTime() - bufferMs);
			const windowEnd = new Date(targetSlot.endAt.getTime() + bufferMs);

			const [otherBookings, blocks] = await Promise.all([
				tx
					.select({ startAt: bookings.startAt, endAt: bookings.endAt })
					.from(bookings)
					.where(
						and(
							eq(bookings.tenantId, tenantId),
							ne(bookings.id, existing.id),
							ne(bookings.status, "CANCELLED"),
							lt(bookings.startAt, windowEnd),
							gt(bookings.endAt, windowStart),
						),
					),
				tx
					.select({ startAt: availabilityBlocks.startAt, endAt: availabilityBlocks.endAt })
					.from(availabilityBlocks)
					.where(
						and(
							eq(availabilityBlocks.tenantId, tenantId),
							lt(availabilityBlocks.startAt, targetSlot.endAt),
							gt(availabilityBlocks.endAt, targetSlot.startAt),
						),
					),
			]);

			const conflict = detectSlotConflict(targetSlot, {
				bufferMinutes: policy.bufferMinutes,
				bookings: otherBookings,
				blocks,
			});

			if (conflict === "BOOKING") {
				throw AppError.conflict("The selected time overlaps another active booking.");
			}

			if (conflict === "BLOCK") {
				throw AppError.conflict("The selected time overlaps an availability block.");
			}

			const [updated] = await tx
				.update(bookings)
				.set({
					startAt: targetSlot.startAt,
					endAt: targetSlot.endAt,
				})
				.where(and(eq(bookings.id, id), eq(bookings.tenantId, tenantId)))
				.returning();

			if (!updated) {
				throw AppError.internal("Failed to reschedule booking.");
			}

			return updated;
		});
	} catch (err) {
		if (isPgError(err, EXCLUSION_VIOLATION)) {
			throw AppError.conflict("The selected time overlaps another active booking.");
		}
		throw err;
	}
};

/** Cancels a CONFIRMED booking, immediately freeing its time range. */
const cancelForTenant = async (tenantId: string, bookingId: string): Promise<Booking> => {
	const id = parseWithSchema(uuidSchema, bookingId);

	return db.transaction(async (tx) => {
		const lockedTenant = await lockTenantForScheduling(tx, tenantId);
		if (!lockedTenant) {
			throw AppError.notFound("Tenant not found.");
		}

		const [existing] = await tx
			.select()
			.from(bookings)
			.where(and(eq(bookings.id, id), eq(bookings.tenantId, tenantId)))
			.limit(1);

		if (!existing) {
			throw AppError.notFound("Booking not found.");
		}

		if (existing.status === "CANCELLED") {
			throw AppError.conflict("Booking is already cancelled.");
		}

		if (existing.status === "COMPLETED") {
			throw AppError.conflict("Completed bookings cannot be cancelled.");
		}

		const [updated] = await tx
			.update(bookings)
			.set({ status: "CANCELLED" })
			.where(and(eq(bookings.id, id), eq(bookings.tenantId, tenantId)))
			.returning();

		if (!updated) {
			throw AppError.internal("Failed to cancel booking.");
		}

		return updated;
	});
};

/** Marks a CONFIRMED booking as COMPLETED. */
const completeForTenant = async (tenantId: string, bookingId: string): Promise<Booking> => {
	const id = parseWithSchema(uuidSchema, bookingId);

	return db.transaction(async (tx) => {
		const lockedTenant = await lockTenantForScheduling(tx, tenantId);
		if (!lockedTenant) {
			throw AppError.notFound("Tenant not found.");
		}

		const [existing] = await tx
			.select()
			.from(bookings)
			.where(and(eq(bookings.id, id), eq(bookings.tenantId, tenantId)))
			.limit(1);

		if (!existing) {
			throw AppError.notFound("Booking not found.");
		}

		if (existing.status === "COMPLETED") {
			throw AppError.conflict("Booking is already completed.");
		}

		if (existing.status === "CANCELLED") {
			throw AppError.conflict("Cancelled bookings cannot be marked as completed.");
		}

		const [updated] = await tx
			.update(bookings)
			.set({ status: "COMPLETED" })
			.where(and(eq(bookings.id, id), eq(bookings.tenantId, tenantId)))
			.returning();

		if (!updated) {
			throw AppError.internal("Failed to complete booking.");
		}

		return updated;
	});
};

export const bookingsServices = {
	listByTenant,
	getById,
	rescheduleForTenant,
	cancelForTenant,
	completeForTenant,
};
