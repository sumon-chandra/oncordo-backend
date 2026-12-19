import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import type { BookingStatus } from "./bookings.interface.js";
import { bookingsServices } from "./bookings.service.js";

const listBookings = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await bookingsServices.listByTenant(req.tenant, {
		date: typeof req.query.date === "string" ? req.query.date : undefined,
		from: typeof req.query.from === "string" ? req.query.from : undefined,
		to: typeof req.query.to === "string" ? req.query.to : undefined,
		status:
			typeof req.query.status === "string"
				? (req.query.status as BookingStatus)
				: undefined,
		page: typeof req.query.page === "string" ? req.query.page : undefined,
		limit: typeof req.query.limit === "string" ? req.query.limit : undefined,
	});

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Bookings retrieved successfully.",
		data,
	});
};

const getBookingById = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await bookingsServices.getById(req.tenant.id, req.params.id as string);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Booking retrieved successfully.",
		data,
	});
};

const rescheduleBooking = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await bookingsServices.rescheduleForTenant(
		req.tenant.id,
		req.params.id as string,
		req.body,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Booking rescheduled successfully.",
		data,
	});
};

const cancelBooking = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await bookingsServices.cancelForTenant(req.tenant.id, req.params.id as string);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Booking cancelled successfully.",
		data,
	});
};

const completeBooking = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await bookingsServices.completeForTenant(req.tenant.id, req.params.id as string);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Booking marked as completed.",
		data,
	});
};

export const bookingsControllers = {
	listBookings,
	getBookingById,
	rescheduleBooking,
	cancelBooking,
	completeBooking,
};
