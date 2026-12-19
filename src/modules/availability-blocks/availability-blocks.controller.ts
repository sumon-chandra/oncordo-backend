import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { availabilityBlocksServices } from "./availability-blocks.service.js";

const listBlocks = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await availabilityBlocksServices.listByTenantId(req.tenant.id, {
		from: typeof req.query.from === "string" ? req.query.from : undefined,
		to: typeof req.query.to === "string" ? req.query.to : undefined,
	});

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Availability blocks retrieved successfully.",
		data,
	});
};

const createBlock = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await availabilityBlocksServices.createForTenant(req.tenant.id, req.body);

	sendResponse(res, {
		statusCode: status.CREATED,
		success: true,
		message: "Availability block created successfully.",
		data,
	});
};

const deleteBlock = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await availabilityBlocksServices.deleteForTenant(
		req.tenant.id,
		req.params.id as string,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Availability block removed successfully.",
		data,
	});
};

export const availabilityBlocksControllers = {
	listBlocks,
	createBlock,
	deleteBlock,
};
