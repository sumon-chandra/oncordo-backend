import { eq } from "drizzle-orm";
import { tenants } from "./schema/index.js";
import type { Transaction } from "./index.js";

/**
 * Serializes schedule-changing writes (bookings, availability blocks) for one
 * tenant by taking a row lock on the tenant. Must be called inside a transaction;
 * the lock is held until it commits or rolls back.
 *
 * Returns the locked tenant row, or undefined if the tenant does not exist.
 */
export const lockTenantForScheduling = async (tx: Transaction, tenantId: string) => {
	const [tenant] = await tx
		.select()
		.from(tenants)
		.where(eq(tenants.id, tenantId))
		.for("update");

	return tenant;
};

/** Postgres SQLSTATE for exclusion-constraint violations. */
export const EXCLUSION_VIOLATION = "23P01";

/** Returns true when `err` (or its cause) is a Postgres error with the given SQLSTATE. */
export const isPgError = (err: unknown, code: string): boolean => {
	let current: unknown = err;
	for (let depth = 0; depth < 3 && current; depth += 1) {
		if (typeof current === "object" && (current as { code?: unknown }).code === code) {
			return true;
		}
		current = (current as { cause?: unknown }).cause;
	}
	return false;
};
