import { and, asc, eq, ilike } from "drizzle-orm";
import { db } from "../../db/index.js";
import {
	bookingStrategyEnum,
	serviceCategories,
	services,
} from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import type {
	BookingStrategy,
	CreateServicePayload,
	ListServicesQuery,
	ServiceDto,
	ServiceWithCategoryDto,
	UpdateServicePayload,
} from "./services.interface.js";

const UUID_REGEX =
	/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DECIMAL_PRICE_REGEX = /^\d{1,10}(?:\.\d{1,2})?$/;
const ISO_CURRENCY_REGEX = /^[A-Z]{3}$/;

const assertUuid = (value: string, label: string) => {
	if (!UUID_REGEX.test(value)) {
		throw AppError.badRequest(`Invalid ${label} ID.`);
	}
};

const parseBasePrice = (value: string | number): string => {
	if (typeof value === "number") {
		if (!Number.isFinite(value) || value < 0) {
			throw AppError.badRequest("basePrice must be a non-negative number.");
		}
		const formatted = value.toFixed(2);
		if (!DECIMAL_PRICE_REGEX.test(formatted)) {
			throw AppError.badRequest("basePrice exceeds Decimal(12,2) precision.");
		}
		return formatted;
	}

	if (typeof value === "string") {
		const trimmed = value.trim();
		if (!DECIMAL_PRICE_REGEX.test(trimmed)) {
			throw AppError.badRequest(
				"basePrice must be a non-negative decimal with up to 2 decimal places.",
			);
		}
		const [whole, fraction = ""] = trimmed.split(".");
		return `${whole}.${fraction.padEnd(2, "0")}`;
	}

	throw AppError.badRequest("basePrice is required.");
};

const parseCurrency = (value: string): string => {
	const normalized = value?.trim().toUpperCase();
	if (!normalized || !ISO_CURRENCY_REGEX.test(normalized)) {
		throw AppError.badRequest(
			"currency must be a 3-letter ISO 4217 code (e.g., BDT, USD).",
		);
	}
	return normalized;
};

const parseOptionalPositiveInt = (
	value: number | null | undefined,
	fieldName: string,
): number | null => {
	if (value === undefined || value === null) return null;
	if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
		throw AppError.badRequest(`${fieldName} must be a positive integer.`);
	}
	return value;
};

const assertTenantCategoryExists = async (
	tenantId: string,
	categoryId: string,
) => {
	assertUuid(categoryId, "service category");

	const [category] = await db
		.select({ id: serviceCategories.id })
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
};

const mapRow = (row: {
	service: ServiceDto;
	category: { id: string; name: string } | null;
}): ServiceWithCategoryDto => ({
	...row.service,
	category: row.category,
});

const create = async (
	tenantId: string,
	payload: CreateServicePayload,
): Promise<ServiceWithCategoryDto> => {
	const name = payload?.name?.trim();
	if (!name || name.length > 255) {
		throw AppError.badRequest(
			"Service name must be between 1 and 255 characters.",
		);
	}

	if (
		!payload?.bookingStrategy ||
		!bookingStrategyEnum.enumValues.includes(payload.bookingStrategy)
	) {
		throw AppError.badRequest(
			`Invalid bookingStrategy. Allowed values: ${bookingStrategyEnum.enumValues.join(", ")}.`,
		);
	}

	const basePrice = parseBasePrice(payload.basePrice);
	const currency = parseCurrency(payload.currency);
	const durationMinutes = parseOptionalPositiveInt(
		payload.durationMinutes,
		"durationMinutes",
	);
	const defaultCapacity = parseOptionalPositiveInt(
		payload.defaultCapacity,
		"defaultCapacity",
	);

	const description =
		payload.description === undefined || payload.description === null
			? null
			: payload.description.trim() || null;

	if (description && description.length > 2000) {
		throw AppError.badRequest("Description must be at most 2000 characters.");
	}

	const categoryId = payload.categoryId ?? null;
	if (categoryId !== null) {
		await assertTenantCategoryExists(tenantId, categoryId);
	}

	const [created] = await db
		.insert(services)
		.values({
			tenantId,
			categoryId,
			name,
			description,
			bookingStrategy: payload.bookingStrategy,
			durationMinutes,
			basePrice,
			currency,
			defaultCapacity,
			requiresStaff: payload.requiresStaff ?? false,
			requiresResource: payload.requiresResource ?? false,
			isActive: payload.isActive ?? true,
		})
		.returning();

	return getById(tenantId, created.id);
};

const getAll = async (
	tenantId: string,
	query: ListServicesQuery = {},
): Promise<ServiceWithCategoryDto[]> => {
	const conditions = [eq(services.tenantId, tenantId)];

	if (query.categoryId !== undefined) {
		assertUuid(query.categoryId, "service category");
		conditions.push(eq(services.categoryId, query.categoryId));
	}

	if (query.bookingStrategy !== undefined) {
		if (!bookingStrategyEnum.enumValues.includes(query.bookingStrategy)) {
			throw AppError.badRequest(
				`Invalid bookingStrategy. Allowed values: ${bookingStrategyEnum.enumValues.join(", ")}.`,
			);
		}
		conditions.push(eq(services.bookingStrategy, query.bookingStrategy));
	}

	if (query.isActive !== undefined) {
		conditions.push(eq(services.isActive, query.isActive));
	}

	const search = query.search?.trim();
	if (search) {
		conditions.push(ilike(services.name, `%${search}%`));
	}

	const rows = await db
		.select({
			service: services,
			category: {
				id: serviceCategories.id,
				name: serviceCategories.name,
			},
		})
		.from(services)
		.leftJoin(
			serviceCategories,
			and(
				eq(services.categoryId, serviceCategories.id),
				eq(serviceCategories.tenantId, tenantId),
			),
		)
		.where(and(...conditions))
		.orderBy(asc(services.name));

	return rows.map(mapRow);
};

const getById = async (
	tenantId: string,
	serviceId: string,
): Promise<ServiceWithCategoryDto> => {
	assertUuid(serviceId, "service");

	const [row] = await db
		.select({
			service: services,
			category: {
				id: serviceCategories.id,
				name: serviceCategories.name,
			},
		})
		.from(services)
		.leftJoin(
			serviceCategories,
			and(
				eq(services.categoryId, serviceCategories.id),
				eq(serviceCategories.tenantId, tenantId),
			),
		)
		.where(and(eq(services.id, serviceId), eq(services.tenantId, tenantId)))
		.limit(1);

	if (!row) {
		throw AppError.notFound("Service not found in this tenant.");
	}

	return mapRow(row);
};

const update = async (
	tenantId: string,
	serviceId: string,
	payload: UpdateServicePayload,
): Promise<ServiceWithCategoryDto> => {
	assertUuid(serviceId, "service");

	const updates: Partial<{
		categoryId: string | null;
		name: string;
		description: string | null;
		bookingStrategy: BookingStrategy;
		durationMinutes: number | null;
		basePrice: string;
		currency: string;
		defaultCapacity: number | null;
		requiresStaff: boolean;
		requiresResource: boolean;
		isActive: boolean;
	}> = {};

	if (payload.categoryId !== undefined) {
		if (payload.categoryId === null) {
			updates.categoryId = null;
		} else {
			await assertTenantCategoryExists(tenantId, payload.categoryId);
			updates.categoryId = payload.categoryId;
		}
	}

	if (payload.name !== undefined) {
		const trimmed = payload.name.trim();
		if (!trimmed || trimmed.length > 255) {
			throw AppError.badRequest(
				"Service name must be between 1 and 255 characters.",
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

	if (payload.bookingStrategy !== undefined) {
		if (!bookingStrategyEnum.enumValues.includes(payload.bookingStrategy)) {
			throw AppError.badRequest(
				`Invalid bookingStrategy. Allowed values: ${bookingStrategyEnum.enumValues.join(", ")}.`,
			);
		}
		updates.bookingStrategy = payload.bookingStrategy;
	}

	if (payload.durationMinutes !== undefined) {
		updates.durationMinutes = parseOptionalPositiveInt(
			payload.durationMinutes,
			"durationMinutes",
		);
	}

	if (payload.basePrice !== undefined) {
		updates.basePrice = parseBasePrice(payload.basePrice);
	}

	if (payload.currency !== undefined) {
		updates.currency = parseCurrency(payload.currency);
	}

	if (payload.defaultCapacity !== undefined) {
		updates.defaultCapacity = parseOptionalPositiveInt(
			payload.defaultCapacity,
			"defaultCapacity",
		);
	}

	if (payload.requiresStaff !== undefined) {
		if (typeof payload.requiresStaff !== "boolean") {
			throw AppError.badRequest("requiresStaff must be a boolean.");
		}
		updates.requiresStaff = payload.requiresStaff;
	}

	if (payload.requiresResource !== undefined) {
		if (typeof payload.requiresResource !== "boolean") {
			throw AppError.badRequest("requiresResource must be a boolean.");
		}
		updates.requiresResource = payload.requiresResource;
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
		.update(services)
		.set(updates)
		.where(and(eq(services.id, serviceId), eq(services.tenantId, tenantId)))
		.returning({ id: services.id });

	if (!updated) {
		throw AppError.notFound("Service not found in this tenant.");
	}

	return getById(tenantId, updated.id);
};

const deactivate = async (
	tenantId: string,
	serviceId: string,
): Promise<ServiceWithCategoryDto> => {
	assertUuid(serviceId, "service");

	const [updated] = await db
		.update(services)
		.set({ isActive: false })
		.where(and(eq(services.id, serviceId), eq(services.tenantId, tenantId)))
		.returning({ id: services.id });

	if (!updated) {
		throw AppError.notFound("Service not found in this tenant.");
	}

	return getById(tenantId, updated.id);
};

export const servicesServices = {
	create,
	getAll,
	getById,
	update,
	deactivate,
};
