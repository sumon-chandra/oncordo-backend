import type {
	businessProfiles,
	businessTypeEnum,
} from "../../db/schema/index.js";

export type BusinessType = (typeof businessTypeEnum.enumValues)[number];
export type BusinessProfileDto = typeof businessProfiles.$inferSelect;

export interface UpdateBusinessProfilePayload {
	displayName?: string;
	businessType?: BusinessType;
	description?: string | null;
	logoUrl?: string | null;
	coverImageUrl?: string | null;
	email?: string | null;
	phone?: string | null;
	website?: string | null;
}
