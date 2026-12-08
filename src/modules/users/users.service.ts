import { and, asc, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { tenantMemberships, tenantRoleEnum, users } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import type {
	TenantMemberDto,
	TenantRole,
	UpdateUserRolePayload,
} from "./users.interface.js";

const memberSelectFields = {
	id: users.id,
	name: users.name,
	email: users.email,
	emailVerified: users.emailVerified,
	image: users.image,
	isActive: users.isActive,
	createdAt: users.createdAt,
	updatedAt: users.updatedAt,
	membershipId: tenantMemberships.id,
	tenantId: tenantMemberships.tenantId,
	role: tenantMemberships.role,
	membershipStatus: tenantMemberships.status,
	joinedAt: tenantMemberships.joinedAt,
};

const getAllUsers = async (tenantId: string): Promise<TenantMemberDto[]> => {
	return db
		.select(memberSelectFields)
		.from(tenantMemberships)
		.innerJoin(users, eq(tenantMemberships.userId, users.id))
		.where(eq(tenantMemberships.tenantId, tenantId))
		.orderBy(asc(tenantMemberships.createdAt));
};

const getUserById = async (tenantId: string, userId: string): Promise<TenantMemberDto> => {
	const [user] = await db
		.select(memberSelectFields)
		.from(tenantMemberships)
		.innerJoin(users, eq(tenantMemberships.userId, users.id))
		.where(and(eq(tenantMemberships.userId, userId), eq(tenantMemberships.tenantId, tenantId)))
		.limit(1);

	if (!user) {
		throw AppError.notFound("User not found in this tenant.");
	}

	return user;
};

const updateUserRole = async (
	tenantId: string,
	actorRole: TenantRole,
	targetUserId: string,
	payload: UpdateUserRolePayload,
): Promise<TenantMemberDto> => {
	if (!payload?.role || !tenantRoleEnum.enumValues.includes(payload.role)) {
		throw AppError.badRequest(
			`Invalid role. Allowed values: ${tenantRoleEnum.enumValues.join(", ")}.`,
		);
	}

	const targetUser = await getUserById(tenantId, targetUserId);

	if (
		actorRole !== "OWNER" &&
		(targetUser.role === "OWNER" ||
			targetUser.role === "ADMIN" ||
			payload.role === "OWNER" ||
			payload.role === "ADMIN")
	) {
		throw AppError.forbidden("Only a tenant owner can assign or modify owner/admin roles.");
	}

	if (targetUser.role === "OWNER" && payload.role !== "OWNER") {
		const activeOwners = await db
			.select({ id: tenantMemberships.id })
			.from(tenantMemberships)
			.innerJoin(users, eq(tenantMemberships.userId, users.id))
			.where(
				and(
					eq(tenantMemberships.tenantId, tenantId),
					eq(tenantMemberships.role, "OWNER"),
					eq(tenantMemberships.status, "ACTIVE"),
					eq(users.isActive, "ACTIVE"),
				),
			);

		if (activeOwners.length <= 1) {
			throw AppError.badRequest("Tenant must retain at least one active owner.");
		}
	}

	await db
		.update(tenantMemberships)
		.set({ role: payload.role })
		.where(and(eq(tenantMemberships.userId, targetUserId), eq(tenantMemberships.tenantId, tenantId)));

	return getUserById(tenantId, targetUserId);
};

export const usersServices = {
	getAllUsers,
	getUserById,
	updateUserRole,
};
