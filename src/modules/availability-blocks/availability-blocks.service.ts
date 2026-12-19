import { and, asc, eq, gt, lt, ne } from "drizzle-orm";
import status from "http-status";
import * as z from "zod";
import { db } from "../../db/index.js";
import { lockTenantForScheduling } from "../../db/locks.js";
import { availabilityBlocks, bookings } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import parseWithSchema from "../../utilities/parse-with-schema.js";
import type {
	AvailabilityBlock,
	CreateAvailabilityBlockPayload,
	ListAvailabilityBlocksQuery,
} from "./availability-blocks.interface.js";

const MAX_BLOCK_DAYS = 366;
const MAX_LIST_RANGE_DAYS = 400;
const DAY_MS = 24 * 60 * 60 * 1000;

const isoDateTime = z.iso
	.datetime({ offset: true, message: "Must be an ISO 8601 date-time, e.g. 2026-12-21T04:00:00Z." })
	.transform((value) => new Date(value));

const createBlockSchema = z
	.strictObject({
		startAt: isoDateTime,
		endAt: isoDateTime,
		reason: z
			.string()
			.trim()
			.max(500)
			.nullish()
			.transform((value) => value || null),
	})
	.refine((input) => input.startAt < input.endAt, {
		message: "startAt must be before endAt.",
		path: ["endAt"],
	})
	.refine((input) => input.endAt.getTime() - input.startAt.getTime() <= MAX_BLOCK_DAYS * DAY_MS, {
		message: `A single block cannot exceed ${MAX_BLOCK_DAYS} days.`,
		path: ["endAt"],
	});

const listQuerySchema = z
	.object({
		from: isoDateTime.optional(),
		to: isoDateTime.optional(),
	})
	.refine((query) => !query.from || !query.to || query.from < query.to, {
		message: "from must be before to.",
		path: ["to"],
	});

/** Lists blocks overlapping [from, to). Defaults to blocks that have not ended yet. */
const listByTenantId = async (
	tenantId: string,
	query: ListAvailabilityBlocksQuery,
): Promise<AvailabilityBlock[]> => {
	const parsed = parseWithSchema(listQuerySchema, query ?? {});
	const from = parsed.from ?? new Date();
	const to = parsed.to ?? new Date(from.getTime() + MAX_LIST_RANGE_DAYS * DAY_MS);

	if (to.getTime() - from.getTime() > MAX_LIST_RANGE_DAYS * DAY_MS) {
		throw AppError.badRequest(`The requested range cannot exceed ${MAX_LIST_RANGE_DAYS} days.`);
	}

	return db
		.select()
		.from(availabilityBlocks)
		.where(
			and(
				eq(availabilityBlocks.tenantId, tenantId),
				lt(availabilityBlocks.startAt, to),
				gt(availabilityBlocks.endAt, from),
			),
		)
		.orderBy(asc(availabilityBlocks.startAt));
};

/**
 * Creates a block. Rejects it if it overlaps any active (non-cancelled) booking:
 * the owner must cancel or reschedule those bookings first. The tenant row lock
 * serializes this check against concurrent booking creation.
 */
const createForTenant = async (
	tenantId: string,
	payload: CreateAvailabilityBlockPayload,
): Promise<AvailabilityBlock> => {
	const input = parseWithSchema(createBlockSchema, payload);

	if (input.endAt <= new Date()) {
		throw AppError.badRequest("Cannot create a block that has already ended.");
	}

	return db.transaction(async (tx) => {
		const tenant = await lockTenantForScheduling(tx, tenantId);
		if (!tenant) {
			throw AppError.notFound("Tenant not found.");
		}

		const conflicts = await tx
			.select({
				id: bookings.id,
				startAt: bookings.startAt,
				endAt: bookings.endAt,
				customerName: bookings.customerName,
			})
			.from(bookings)
			.where(
				and(
					eq(bookings.tenantId, tenantId),
					ne(bookings.status, "CANCELLED"),
					lt(bookings.startAt, input.endAt),
					gt(bookings.endAt, input.startAt),
				),
			)
			.orderBy(asc(bookings.startAt))
			.limit(20);

		if (conflicts.length > 0) {
			throw new AppError({
				statusCode: status.CONFLICT,
				code: "CONFLICT",
				message:
					"This period overlaps existing bookings. Cancel or reschedule them before blocking the time.",
				meta: { conflictingBookings: conflicts },
			});
		}

		const [created] = await tx
			.insert(availabilityBlocks)
			.values({
				tenantId,
				startAt: input.startAt,
				endAt: input.endAt,
				reason: input.reason,
			})
			.returning();

		if (!created) {
			throw AppError.internal("Failed to create availability block.");
		}

		return created;
	});
};

const deleteForTenant = async (tenantId: string, blockId: string): Promise<AvailabilityBlock> => {
	const id = parseWithSchema(z.uuid({ message: "Invalid block id." }), blockId);

	const [deleted] = await db
		.delete(availabilityBlocks)
		.where(and(eq(availabilityBlocks.id, id), eq(availabilityBlocks.tenantId, tenantId)))
		.returning();

	if (!deleted) {
		throw AppError.notFound("Availability block not found.");
	}

	return deleted;
};

export const availabilityBlocksServices = {
	listByTenantId,
	createForTenant,
	deleteForTenant,
};
