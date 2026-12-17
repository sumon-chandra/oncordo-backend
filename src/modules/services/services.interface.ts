import type { bookingStrategyEnum, services } from "../../db/schema/index.js";

export type BookingStrategy = (typeof bookingStrategyEnum.enumValues)[number];
export type ServiceDto = typeof services.$inferSelect;

export interface ServiceCategorySummary {
	id: string;
	name: string;
}

export interface ServiceWithCategoryDto extends ServiceDto {
	category: ServiceCategorySummary | null;
}

export interface CreateServicePayload {
	categoryId?: string | null;
	name: string;
	description?: string | null;
	bookingStrategy: BookingStrategy;
	durationMinutes?: number | null;
	basePrice: string | number;
	currency: string;
	defaultCapacity?: number | null;
	requiresStaff?: boolean;
	requiresResource?: boolean;
	isActive?: boolean;
}

export interface UpdateServicePayload {
	categoryId?: string | null;
	name?: string;
	description?: string | null;
	bookingStrategy?: BookingStrategy;
	durationMinutes?: number | null;
	basePrice?: string | number;
	currency?: string;
	defaultCapacity?: number | null;
	requiresStaff?: boolean;
	requiresResource?: boolean;
	isActive?: boolean;
}

export interface ListServicesQuery {
	categoryId?: string;
	bookingStrategy?: BookingStrategy;
	isActive?: boolean;
	search?: string;
}
