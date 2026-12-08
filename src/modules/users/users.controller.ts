import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { usersServices } from "./users.service.js";

const getAllUsers = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await usersServices.getAllUsers(req.tenant.id);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Users retrieved successfully.",
		data,
	});
};

const getUserById = async (req: Request, res: Response) => {
	if (!req.tenant) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await usersServices.getUserById(req.tenant.id, req.params.id as string);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "User retrieved successfully.",
		data,
	});
};

const updateUserRole = async (req: Request, res: Response) => {
	if (!req.tenant || !req.tenantMembership) {
		throw AppError.forbidden("Tenant context is required.");
	}

	const data = await usersServices.updateUserRole(
		req.tenant.id,
		req.tenantMembership.role,
		req.params.id as string,
		req.body,
	);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "User role updated successfully.",
		data,
	});
};

export const usersControllers = {
	getAllUsers,
	getUserById,
	updateUserRole,
};
