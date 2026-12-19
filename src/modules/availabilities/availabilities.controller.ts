import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { availabilitiesServices } from "./availabilities.service.js";

const getAvailability = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const intervals = await availabilitiesServices.listByTenantId(req.tenant.id);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Weekly availability retrieved successfully.",
		data: { timezone: req.tenant.timezone, intervals },
	});
};

const replaceAvailability = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const intervals = await availabilitiesServices.replaceForTenant(req.tenant.id, req.body);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Weekly availability updated successfully.",
		data: { timezone: req.tenant.timezone, intervals },
	});
};

export const availabilitiesControllers = {
	getAvailability,
	replaceAvailability,
};
