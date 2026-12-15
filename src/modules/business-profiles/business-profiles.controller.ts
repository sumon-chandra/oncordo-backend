import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { businessProfilesServices } from "./business-profiles.service.js";

const getMyBusinessProfile = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await businessProfilesServices.getByTenantId(req.tenant.id);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Business profile retrieved successfully.",
		data,
	});
};

const updateMyBusinessProfile = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await businessProfilesServices.updateByTenantId(
		req.tenant.id,
		req.tenant.name,
		req.body,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Business profile updated successfully.",
		data,
	});
};

export const businessProfilesControllers = {
	getMyBusinessProfile,
	updateMyBusinessProfile,
};
