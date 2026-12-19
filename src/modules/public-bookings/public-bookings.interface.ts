import type { bookings } from "../../db/schema/index.js";

export type Booking = typeof bookings.$inferSelect;

export interface CreatePublicBookingPayload {
	customerName: string;
	customerEmail: string;
	customerPhone?: string | null;
	startAt: string;
}

export interface PublicSlotDto {
	startAt: string;
	endAt: string;
	localStartTime: string;
	localEndTime: string;
}

export interface PublicAvailabilityDto {
	date: string;
	timezone: string;
	slotDurationMinutes: number;
	slots: PublicSlotDto[];
}

export interface PublicBookingConfirmationDto {
	reference: string;
	status: Booking["status"];
	customerName: string;
	customerEmail: string;
	customerPhone: string | null;
	startAt: string;
	endAt: string;
	business: {
		name: string;
		slug: string;
		timezone: string;
	};
}
