import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "../../db/index.js";
import { businessProfiles, businessTypeEnum } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import type {
	BusinessProfileDto,
	BusinessType,
	UpdateBusinessProfilePayload,
} from "./business-profiles.interface.js";

const urlSchema = z.string().url();
const emailSchema = z.string().email().max(255);

const parseOptionalNullableText = (
	value: string | null,
	fieldName: string,
	maxLength: number,
): string | null => {
	if (value === null) return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	if (trimmed.length > maxLength) {
		throw AppError.badRequest(`${fieldName} must be at most ${maxLength} characters.`);
	}
	return trimmed;
};

const parseOptionalNullableUrl = (
	value: string | null,
	fieldName: string,
): string | null => {
	if (value === null) return null;
	const trimmed = value.trim();
	if (!trimmed) return null;
	const parsed = urlSchema.safeParse(trimmed);
	if (!parsed.success) {
		throw AppError.badRequest(`${fieldName} must be a valid URL.`);
	}
	return trimmed;
};

const parseOptionalNullableEmail = (value: string | null): string | null => {
	if (value === null) return null;
	const trimmed = value.trim().toLowerCase();
	if (!trimmed) return null;
	const parsed = emailSchema.safeParse(trimmed);
	if (!parsed.success) {
		throw AppError.badRequest("Business email must be a valid email address.");
	}
	return trimmed;
};

const getByTenantId = async (tenantId: string): Promise<BusinessProfileDto> => {
	const [profile] = await db
		.select()
		.from(businessProfiles)
		.where(eq(businessProfiles.tenantId, tenantId))
		.limit(1);

	if (!profile) {
		throw AppError.notFound("Business profile not found for this tenant.");
	}

	return profile;
};

const updateByTenantId = async (
	tenantId: string,
	fallbackDisplayName: string,
	payload: UpdateBusinessProfilePayload,
): Promise<BusinessProfileDto> => {
	const updates: Partial<{
		displayName: string;
		businessType: BusinessType;
		description: string | null;
		logoUrl: string | null;
		coverImageUrl: string | null;
		email: string | null;
		phone: string | null;
		website: string | null;
	}> = {};

	if (payload.displayName !== undefined) {
		const trimmed = payload.displayName.trim();
		if (!trimmed || trimmed.length > 255) {
			throw AppError.badRequest(
				"Business displayName must be between 1 and 255 characters.",
			);
		}
		updates.displayName = trimmed;
	}

	if (payload.businessType !== undefined) {
		if (!businessTypeEnum.enumValues.includes(payload.businessType)) {
			throw AppError.badRequest(
				`Invalid businessType. Allowed values: ${businessTypeEnum.enumValues.join(", ")}.`,
			);
		}
		updates.businessType = payload.businessType;
	}

	if (payload.description !== undefined) {
		updates.description = parseOptionalNullableText(
			payload.description,
			"description",
			2000,
		);
	}

	if (payload.logoUrl !== undefined) {
		updates.logoUrl = parseOptionalNullableUrl(payload.logoUrl, "logoUrl");
	}

	if (payload.coverImageUrl !== undefined) {
		updates.coverImageUrl = parseOptionalNullableUrl(
			payload.coverImageUrl,
			"coverImageUrl",
		);
	}

	if (payload.email !== undefined) {
		updates.email = parseOptionalNullableEmail(payload.email);
	}

	if (payload.phone !== undefined) {
		updates.phone = parseOptionalNullableText(payload.phone, "phone", 50);
	}

	if (payload.website !== undefined) {
		updates.website = parseOptionalNullableUrl(payload.website, "website");
	}

	if (Object.keys(updates).length === 0) {
		throw AppError.badRequest("No valid fields provided for update.");
	}

	const [existing] = await db
		.select({ id: businessProfiles.id })
		.from(businessProfiles)
		.where(eq(businessProfiles.tenantId, tenantId))
		.limit(1);

	if (!existing) {
		const [created] = await db
			.insert(businessProfiles)
			.values({
				tenantId,
				displayName: updates.displayName ?? fallbackDisplayName,
				businessType: updates.businessType ?? "OTHER",
				description: updates.description ?? null,
				logoUrl: updates.logoUrl ?? null,
				coverImageUrl: updates.coverImageUrl ?? null,
				email: updates.email ?? null,
				phone: updates.phone ?? null,
				website: updates.website ?? null,
			})
			.returning();

		return created;
	}

	const [updated] = await db
		.update(businessProfiles)
		.set(updates)
		.where(eq(businessProfiles.tenantId, tenantId))
		.returning();

	if (!updated) {
		throw AppError.notFound("Business profile not found for this tenant.");
	}

	return updated;
};

export const businessProfilesServices = {
	getByTenantId,
	updateByTenantId,
};
