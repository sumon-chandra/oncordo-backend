import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { serviceCategoriesServices } from "./service-categories.service.js";

const parseOptionalBooleanQuery = (value: unknown, fieldName: string): boolean | undefined => {
	if (value === undefined) return undefined;
	if (value === "true") return true;
	if (value === "false") return false;
	throw AppError.badRequest(`${fieldName} query parameter must be "true" or "false".`);
};

const create = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await serviceCategoriesServices.create(req.tenant.id, req.body);

	sendResponse(res, {
		statusCode: status.CREATED,
		success: true,
		message: "Service category created successfully.",
		data,
	});
};

const getAll = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const isActive = parseOptionalBooleanQuery(req.query.isActive, "isActive");
	const search =
		typeof req.query.search === "string" ? req.query.search : undefined;

	const data = await serviceCategoriesServices.getAll(req.tenant.id, {
		isActive,
		search,
	});

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Service categories retrieved successfully.",
		data,
	});
};

const getById = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await serviceCategoriesServices.getById(
		req.tenant.id,
		req.params.id as string,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Service category retrieved successfully.",
		data,
	});
};

const update = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await serviceCategoriesServices.update(
		req.tenant.id,
		req.params.id as string,
		req.body,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Service category updated successfully.",
		data,
	});
};

const remove = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await serviceCategoriesServices.remove(
		req.tenant.id,
		req.params.id as string,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Service category deleted successfully.",
		data,
	});
};

export const serviceCategoriesControllers = {
	create,
	getAll,
	getById,
	update,
	remove,
};
