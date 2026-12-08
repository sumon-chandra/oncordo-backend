import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { tenantsServices } from "./tenants.service.js";

const createTenant = async (req: Request, res: Response) => {
	if (!req.user) {
		throw AppError.unauthorized("Authentication required.");
	}

	const data = await tenantsServices.createTenant(req.user.id, req.body);

	sendResponse(res, {
		statusCode: status.CREATED,
		success: true,
		message: "Tenant created successfully.",
		data,
	});
};

const getTenantBySlug = async (req: Request, res: Response) => {
	const data = await tenantsServices.getTenantBySlug(req.params.slug as string);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Tenant retrieved successfully.",
		data,
	});
};

const getMyTenant = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Tenant retrieved successfully.",
		data: req.tenant,
	});
};

const updateMyTenant = async (req: Request, res: Response) => {
	if (!req.tenant || !req.tenantMembership) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await tenantsServices.updateTenant(
		req.tenant.id,
		req.tenantMembership.role,
		req.body,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Tenant updated successfully.",
		data,
	});
};

export const tenantsControllers = {
	createTenant,
	getTenantBySlug,
	getMyTenant,
	updateMyTenant,
};
