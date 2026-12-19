import type { bookings, bookingStatusEnum } from "../../db/schema/index.js";

export type Booking = typeof bookings.$inferSelect;
export type BookingStatus = (typeof bookingStatusEnum.enumValues)[number];

export interface ListBookingsQuery {
	date?: string;
	from?: string;
	to?: string;
	status?: BookingStatus;
	page?: string | number;
	limit?: string | number;
}

export interface PaginatedBookingsDto {
	bookings: Booking[];
	pagination: {
		page: number;
		limit: number;
		total: number;
		totalPages: number;
	};
}

export interface RescheduleBookingPayload {
	startAt: string;
}
