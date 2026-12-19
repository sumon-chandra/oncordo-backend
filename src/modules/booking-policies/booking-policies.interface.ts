import type { bookingPolicies } from "../../db/schema/index.js";

export type BookingPolicy = typeof bookingPolicies.$inferSelect;

export interface UpdateBookingPolicyPayload {
	slotDurationMinutes?: number;
	minimumNoticeMinutes?: number;
	advanceBookingDays?: number;
	bufferMinutes?: number;
}
