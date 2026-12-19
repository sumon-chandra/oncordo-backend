import { eq } from "drizzle-orm";
import * as z from "zod";
import { db, type DbClient } from "../../db/index.js";
import { bookingPolicies } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import parseWithSchema from "../../utilities/parse-with-schema.js";
import type { BookingPolicy, UpdateBookingPolicyPayload } from "./booking-policies.interface.js";

const updateBookingPolicySchema = z
	.strictObject({
		slotDurationMinutes: z.int().min(5).max(1440),
		minimumNoticeMinutes: z.int().min(0).max(60 * 24 * 30),
		advanceBookingDays: z.int().min(1).max(365),
		bufferMinutes: z.int().min(0).max(240),
	})
	.partial();

/**
 * Returns the tenant's booking policy, creating one with defaults if missing
 * (covers tenants created before booking policies existed).
 */
const getOrCreateByTenantId = async (
	tenantId: string,
	client: DbClient = db,
): Promise<BookingPolicy> => {
	const [existing] = await client
		.select()
		.from(bookingPolicies)
		.where(eq(bookingPolicies.tenantId, tenantId))
		.limit(1);

	if (existing) return existing;

	await client.insert(bookingPolicies).values({ tenantId }).onConflictDoNothing();

	const [created] = await client
		.select()
		.from(bookingPolicies)
		.where(eq(bookingPolicies.tenantId, tenantId))
		.limit(1);

	if (!created) {
		throw AppError.internal("Failed to initialize booking policy.");
	}

	return created;
};

const updateByTenantId = async (
	tenantId: string,
	payload: UpdateBookingPolicyPayload,
): Promise<BookingPolicy> => {
	const updates = parseWithSchema(updateBookingPolicySchema, payload ?? {});

	if (Object.keys(updates).length === 0) {
		throw AppError.badRequest("No valid fields provided for update.");
	}

	await getOrCreateByTenantId(tenantId);

	const [updated] = await db
		.update(bookingPolicies)
		.set(updates)
		.where(eq(bookingPolicies.tenantId, tenantId))
		.returning();

	if (!updated) {
		throw AppError.notFound("Booking policy not found for this tenant.");
	}

	return updated;
};

export const bookingPoliciesServices = {
	getOrCreateByTenantId,
	updateByTenantId,
};
