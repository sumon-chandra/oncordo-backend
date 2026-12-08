import type {
	membershipStatusEnum,
	tenantRoleEnum,
	users,
} from "../../db/schema/index.js";

export type TenantRole = (typeof tenantRoleEnum.enumValues)[number];
export type MembershipStatus = (typeof membershipStatusEnum.enumValues)[number];
export type UserDto = typeof users.$inferSelect;

export interface TenantMemberDto extends Omit<UserDto, "role"> {
	membershipId: string;
	tenantId: string;
	role: TenantRole;
	membershipStatus: MembershipStatus;
	joinedAt: Date | null;
}

export interface UpdateUserRolePayload {
	role: TenantRole;
}
