import type { availabilityBlocks } from "../../db/schema/index.js";

export type AvailabilityBlock = typeof availabilityBlocks.$inferSelect;

export interface CreateAvailabilityBlockPayload {
	startAt: string;
	endAt: string;
	reason?: string | null;
}

export interface ListAvailabilityBlocksQuery {
	from?: string;
	to?: string;
}
