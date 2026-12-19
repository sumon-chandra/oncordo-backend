import type { Request, Response } from "express";
import status from "http-status";
import sendResponse from "../../utilities/send-response.js";
import { publicBookingsServices } from "./public-bookings.service.js";

const getBusiness = async (req: Request, res: Response) => {
	const data = await publicBookingsServices.getPublicProfile(req.params.slug as string);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Business retrieved successfully.",
		data,
	});
};

const getAvailability = async (req: Request, res: Response) => {
	const data = await publicBookingsServices.getAvailability(req.params.slug as string, {
		date: req.query.date,
	});

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Available slots retrieved successfully.",
		data,
	});
};

const createBooking = async (req: Request, res: Response) => {
	const data = await publicBookingsServices.createBooking(req.params.slug as string, req.body);

	sendResponse(res, {
		statusCode: status.CREATED,
		success: true,
		message: "Booking confirmed.",
		data,
	});
};

const getBookingByReference = async (req: Request, res: Response) => {
	const data = await publicBookingsServices.getBookingByReference(
		req.params.slug as string,
		req.params.reference as string,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Booking retrieved successfully.",
		data,
	});
};

export const publicBookingsControllers = {
	getBusiness,
	getAvailability,
	createBooking,
	getBookingByReference,
};
