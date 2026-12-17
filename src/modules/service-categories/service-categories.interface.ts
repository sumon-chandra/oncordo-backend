import type { serviceCategories } from "../../db/schema/index.js";

export type ServiceCategoryDto = typeof serviceCategories.$inferSelect;

export interface CreateServiceCategoryPayload {
	name: string;
	description?: string | null;
	isActive?: boolean;
}

export interface UpdateServiceCategoryPayload {
	name?: string;
	description?: string | null;
	isActive?: boolean;
}

export interface ListServiceCategoriesQuery {
	isActive?: boolean;
	search?: string;
}
