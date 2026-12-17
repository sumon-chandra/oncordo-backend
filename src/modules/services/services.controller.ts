import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import type { BookingStrategy } from "./services.interface.js";
import { servicesServices } from "./services.service.js";

const parseOptionalBooleanQuery = (
	value: unknown,
	fieldName: string,
): boolean | undefined => {
	if (value === undefined) return undefined;
	if (value === "true") return true;
	if (value === "false") return false;
	throw AppError.badRequest(
		`${fieldName} query parameter must be "true" or "false".`,
	);
};

const create = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await servicesServices.create(req.tenant.id, req.body);

	sendResponse(res, {
		statusCode: status.CREATED,
		success: true,
		message: "Service created successfully.",
		data,
	});
};

const getAll = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const categoryId =
		typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
	const bookingStrategy =
		typeof req.query.bookingStrategy === "string"
			? (req.query.bookingStrategy as BookingStrategy)
			: undefined;
	const isActive = parseOptionalBooleanQuery(req.query.isActive, "isActive");
	const search =
		typeof req.query.search === "string" ? req.query.search : undefined;

	const data = await servicesServices.getAll(req.tenant.id, {
		categoryId,
		bookingStrategy,
		isActive,
		search,
	});

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Services retrieved successfully.",
		data,
	});
};

const getById = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await servicesServices.getById(
		req.tenant.id,
		req.params.id as string,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Service retrieved successfully.",
		data,
	});
};

const update = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await servicesServices.update(
		req.tenant.id,
		req.params.id as string,
		req.body,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Service updated successfully.",
		data,
	});
};

const deactivate = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await servicesServices.deactivate(
		req.tenant.id,
		req.params.id as string,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Service deactivated successfully.",
		data,
	});
};

export const servicesControllers = {
	create,
	getAll,
	getById,
	update,
	deactivate,
};
