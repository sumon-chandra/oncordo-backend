import { and, asc, eq, ilike, ne } from "drizzle-orm";
import { db } from "../../db/index.js";
import { serviceCategories } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import type {
	CreateServiceCategoryPayload,
	ListServiceCategoriesQuery,
	ServiceCategoryDto,
	UpdateServiceCategoryPayload,
} from "./service-categories.interface.js";

const UUID_REGEX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const assertUuid = (value: string, label: string) => {
	if (!UUID_REGEX.test(value)) {
		throw AppError.badRequest(`Invalid ${label} ID.`);
	}
};

const create = async (
	tenantId: string,
	payload: CreateServiceCategoryPayload,
): Promise<ServiceCategoryDto> => {
	const name = payload?.name?.trim();
	if (!name || name.length > 255) {
		throw AppError.badRequest(
			"Service category name must be between 1 and 255 characters.",
		);
	}

	const description =
		payload.description === undefined || payload.description === null
			? null
			: payload.description.trim() || null;

	if (description && description.length > 2000) {
		throw AppError.badRequest("Description must be at most 2000 characters.");
	}

	const [existing] = await db
		.select({ id: serviceCategories.id })
		.from(serviceCategories)
		.where(
			and(
				eq(serviceCategories.tenantId, tenantId),
				eq(serviceCategories.name, name),
			),
		)
		.limit(1);

	if (existing) {
		throw AppError.conflict(
			`A service category named "${name}" already exists in this tenant.`,
		);
	}

	const [created] = await db
		.insert(serviceCategories)
		.values({
			tenantId,
			name,
			description,
			isActive: payload.isActive ?? true,
		})
		.returning();

	return created;
};

const getAll = async (
	tenantId: string,
	query: ListServiceCategoriesQuery = {},
): Promise<ServiceCategoryDto[]> => {
	const conditions = [eq(serviceCategories.tenantId, tenantId)];

	if (query.isActive !== undefined) {
		conditions.push(eq(serviceCategories.isActive, query.isActive));
	}

	const search = query.search?.trim();
	if (search) {
		conditions.push(ilike(serviceCategories.name, `%${search}%`));
	}

	return db
		.select()
		.from(serviceCategories)
		.where(and(...conditions))
		.orderBy(asc(serviceCategories.name));
};

const getById = async (
	tenantId: string,
	categoryId: string,
): Promise<ServiceCategoryDto> => {
	assertUuid(categoryId, "service category");

	const [category] = await db
		.select()
		.from(serviceCategories)
		.where(
			and(
				eq(serviceCategories.id, categoryId),
				eq(serviceCategories.tenantId, tenantId),
			),
		)
		.limit(1);

	if (!category) {
		throw AppError.notFound("Service category not found in this tenant.");
	}

	return category;
};

const update = async (
	tenantId: string,
	categoryId: string,
	payload: UpdateServiceCategoryPayload,
): Promise<ServiceCategoryDto> => {
	assertUuid(categoryId, "service category");

	const updates: Partial<{
		name: string;
		description: string | null;
		isActive: boolean;
	}> = {};

	if (payload.name !== undefined) {
		const trimmed = payload.name.trim();
		if (!trimmed || trimmed.length > 255) {
			throw AppError.badRequest(
				"Service category name must be between 1 and 255 characters.",
			);
		}

		const [conflict] = await db
			.select({ id: serviceCategories.id })
			.from(serviceCategories)
			.where(
				and(
					eq(serviceCategories.tenantId, tenantId),
					eq(serviceCategories.name, trimmed),
					ne(serviceCategories.id, categoryId),
				),
			)
			.limit(1);

		if (conflict) {
			throw AppError.conflict(
				`A service category named "${trimmed}" already exists in this tenant.`,
			);
		}

		updates.name = trimmed;
	}

	if (payload.description !== undefined) {
		const trimmed =
			payload.description === null ? null : payload.description.trim() || null;
		if (trimmed && trimmed.length > 2000) {
			throw AppError.badRequest("Description must be at most 2000 characters.");
		}
		updates.description = trimmed;
	}

	if (payload.isActive !== undefined) {
		if (typeof payload.isActive !== "boolean") {
			throw AppError.badRequest("isActive must be a boolean.");
		}
		updates.isActive = payload.isActive;
	}

	if (Object.keys(updates).length === 0) {
		throw AppError.badRequest("No valid fields provided for update.");
	}

	const [updated] = await db
		.update(serviceCategories)
		.set(updates)
		.where(
			and(
				eq(serviceCategories.id, categoryId),
				eq(serviceCategories.tenantId, tenantId),
			),
		)
		.returning();

	if (!updated) {
		throw AppError.notFound("Service category not found in this tenant.");
	}

	return updated;
};

const remove = async (
	tenantId: string,
	categoryId: string,
): Promise<ServiceCategoryDto> => {
	assertUuid(categoryId, "service category");

	const [deleted] = await db
		.delete(serviceCategories)
		.where(
			and(
				eq(serviceCategories.id, categoryId),
				eq(serviceCategories.tenantId, tenantId),
			),
		)
		.returning();

	if (!deleted) {
		throw AppError.notFound("Service category not found in this tenant.");
	}

	return deleted;
};

export const serviceCategoriesServices = {
	create,
	getAll,
	getById,
	update,
	remove,
};
