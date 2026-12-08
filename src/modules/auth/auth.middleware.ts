import type { NextFunction, Request, Response } from "express";
import { and, asc, eq } from "drizzle-orm";
import { fromNodeHeaders } from "better-auth/node";
import { db } from "../../db/index.js";
import { tenantMemberships, tenants } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import { auth } from "./auth.config.js";
import type { TenantRole, UserRole } from "./auth.interface.js";
import "./auth.interface.js";

const UUID_REGEX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const attachSession = async (req: Request, res: Response, next: NextFunction) => {
	const result = await auth.api.getSession({
		headers: fromNodeHeaders(req.headers),
	});

	if (result) {
		req.user = result.user;
		req.session = result.session;
	}

	next();
};

export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
	const result = await auth.api.getSession({
		headers: fromNodeHeaders(req.headers),
	});

	if (!result) {
		throw AppError.unauthorized("Authentication required.");
	}

	if (result.user.isActive && result.user.isActive !== "ACTIVE") {
		throw AppError.forbidden("Your account is not active.");
	}

	req.user = result.user;
	req.session = result.session;
	next();
};

export const requireTenant = async (req: Request, res: Response, next: NextFunction) => {
	if (!req.user) {
		throw AppError.unauthorized("Authentication required.");
	}

	const rawTenantHeader = req.headers["x-tenant-id"];
	const requestedTenantId =
		typeof rawTenantHeader === "string" && rawTenantHeader.trim().length > 0
			? rawTenantHeader.trim()
			: undefined;

	if (requestedTenantId && !UUID_REGEX.test(requestedTenantId)) {
		throw AppError.badRequest("Invalid x-tenant-id header.");
	}

	const conditions = [
		eq(tenantMemberships.userId, req.user.id),
		eq(tenantMemberships.status, "ACTIVE"),
	];

	if (requestedTenantId) {
		conditions.push(eq(tenantMemberships.tenantId, requestedTenantId));
	}

	const [row] = await db
		.select({
			tenant: tenants,
			membership: tenantMemberships,
		})
		.from(tenantMemberships)
		.innerJoin(tenants, eq(tenantMemberships.tenantId, tenants.id))
		.where(and(...conditions))
		.orderBy(asc(tenantMemberships.createdAt))
		.limit(1);

	if (!row) {
		throw AppError.forbidden(
			requestedTenantId
				? "You do not have an active membership for this tenant."
				: "No active tenant membership found for this user.",
		);
	}

	if (row.tenant.status !== "ACTIVE") {
		throw AppError.forbidden(`Tenant is currently ${row.tenant.status}.`);
	}

	req.tenant = row.tenant;
	req.tenantMembership = row.membership;
	next();
};

export const requireRole = (...allowedRoles: Array<TenantRole | UserRole>) => {
	return (req: Request, res: Response, next: NextFunction) => {
		if (!req.user) {
			throw AppError.unauthorized("Authentication required.");
		}

		const currentRole = (req.tenantMembership?.role ?? req.user.role) as
			| TenantRole
			| UserRole
			| undefined;

		if (!currentRole || !allowedRoles.includes(currentRole)) {
			throw AppError.forbidden("You do not have permission to perform this action.");
		}

		next();
	};
};
