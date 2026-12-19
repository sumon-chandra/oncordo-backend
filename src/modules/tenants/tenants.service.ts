import { and, eq, ne } from "drizzle-orm";
import * as z from "zod";
import { db } from "../../db/index.js";
import {
	bookingPolicies,
	tenantMemberships,
	tenants,
	tenantStatusEnum,
} from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import parseWithSchema from "../../utilities/parse-with-schema.js";
import { isValidTimeZone } from "../../utilities/time-zone.js";
import type { TenantRole } from "../auth/auth.interface.js";
import type { CreateTenantPayload, Tenant, UpdateTenantPayload } from "./tenants.interface.js";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const normalizeSlug = (value: string): string => {
	return value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
};

export const slugSchema = z
	.string()
	.transform(normalizeSlug)
	.refine((slug) => slug.length >= 2 && slug.length <= 100 && SLUG_REGEX.test(slug), {
		message: "Slug must be 2–100 lowercase alphanumeric characters or hyphens.",
	});

export const timezoneSchema = z
	.string()
	.trim()
	.min(1)
	.max(64)
	.refine(isValidTimeZone, { message: "Must be a valid IANA timezone, e.g. Asia/Dhaka." });

const descriptionSchema = z
	.string()
	.trim()
	.max(2000)
	.nullable()
	.transform((value) => (value ? value : null));

const createTenantSchema = z.object({
	name: z.string().trim().min(1).max(255),
	slug: slugSchema.optional(),
	description: descriptionSchema.optional(),
	timezone: timezoneSchema.optional(),
});

const updateTenantSchema = z
	.strictObject({
		name: z.string().trim().min(1).max(255),
		slug: slugSchema,
		description: descriptionSchema,
		timezone: timezoneSchema,
		status: z.enum(tenantStatusEnum.enumValues),
	})
	.partial();

const assertSlugAvailable = async (slug: string, excludeTenantId?: string) => {
	const conditions = [eq(tenants.slug, slug)];
	if (excludeTenantId) conditions.push(ne(tenants.id, excludeTenantId));

	const [conflict] = await db
		.select({ id: tenants.id })
		.from(tenants)
		.where(and(...conditions))
		.limit(1);

	if (conflict) {
		throw AppError.conflict(`A business with slug "${slug}" already exists.`);
	}
};

const createTenant = async (ownerUserId: string, payload: CreateTenantPayload): Promise<Tenant> => {
	const input = parseWithSchema(createTenantSchema, payload);
	const slug = input.slug ?? normalizeSlug(input.name);

	if (slug.length < 2 || !SLUG_REGEX.test(slug)) {
		throw AppError.badRequest("Could not derive a valid slug from the name; provide a slug.");
	}

	await assertSlugAvailable(slug);

	return db.transaction(async (tx) => {
		const [tenant] = await tx
			.insert(tenants)
			.values({
				name: input.name,
				slug,
				description: input.description ?? null,
				timezone: input.timezone ?? "UTC",
			})
			.returning();

		if (!tenant) {
			throw AppError.internal("Failed to create tenant.");
		}

		await tx.insert(tenantMemberships).values({
			tenantId: tenant.id,
			userId: ownerUserId,
			role: "OWNER",
			status: "ACTIVE",
			joinedAt: new Date(),
		});

		await tx.insert(bookingPolicies).values({ tenantId: tenant.id });

		return tenant;
	});
};

const updateTenant = async (
	tenantId: string,
	actorRole: TenantRole,
	payload: UpdateTenantPayload,
): Promise<Tenant> => {
	const updates = parseWithSchema(updateTenantSchema, payload ?? {});

	if (Object.keys(updates).length === 0) {
		throw AppError.badRequest("No valid fields provided for update.");
	}

	if (updates.status !== undefined && actorRole !== "OWNER") {
		throw AppError.forbidden("Only a tenant owner can change tenant status.");
	}

	if (updates.slug !== undefined) {
		await assertSlugAvailable(updates.slug, tenantId);
	}

	const [updated] = await db
		.update(tenants)
		.set(updates)
		.where(eq(tenants.id, tenantId))
		.returning();

	if (!updated) {
		throw AppError.notFound("Tenant not found.");
	}

	return updated;
};

export const tenantsServices = {
	createTenant,
	updateTenant,
};
