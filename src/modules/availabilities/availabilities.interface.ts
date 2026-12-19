import type { businessAvailabilities } from "../../db/schema/index.js";

export type BusinessAvailability = typeof businessAvailabilities.$inferSelect;

export interface AvailabilityIntervalInput {
	dayOfWeek: number;
	startTime: string;
	endTime: string;
	isActive?: boolean;
}

export interface ReplaceAvailabilityPayload {
	intervals: AvailabilityIntervalInput[];
}

export interface AvailabilityIntervalDto {
	id: string;
	dayOfWeek: number;
	startTime: string;
	endTime: string;
	isActive: boolean;
}
