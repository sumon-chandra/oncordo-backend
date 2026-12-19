import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { bookingPoliciesServices } from "./booking-policies.service.js";

const getBookingPolicy = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await bookingPoliciesServices.getOrCreateByTenantId(req.tenant.id);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Booking policy retrieved successfully.",
		data,
	});
};

const updateBookingPolicy = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await bookingPoliciesServices.updateByTenantId(req.tenant.id, req.body);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Booking policy updated successfully.",
		data,
	});
};

export const bookingPoliciesControllers = {
	getBookingPolicy,
	updateBookingPolicy,
};
