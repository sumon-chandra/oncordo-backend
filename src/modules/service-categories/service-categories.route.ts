import { Router } from "express";
import {
	requireAuth,
	requireRole,
	requireTenant,
} from "../auth/auth.middleware.js";
import { serviceCategoriesControllers } from "./service-categories.controller.js";

const serviceCategoriesRoute = Router();

serviceCategoriesRoute.use(requireAuth, requireTenant);

serviceCategoriesRoute.get(
	"/",
	requireRole("OWNER", "ADMIN", "MANAGER", "STAFF"),
	serviceCategoriesControllers.getAll,
);
serviceCategoriesRoute.get(
	"/:id",
	requireRole("OWNER", "ADMIN", "MANAGER", "STAFF"),
	serviceCategoriesControllers.getById,
);
serviceCategoriesRoute.post(
	"/",
	requireRole("OWNER", "ADMIN", "MANAGER"),
	serviceCategoriesControllers.create,
);
serviceCategoriesRoute.patch(
	"/:id",
	requireRole("OWNER", "ADMIN", "MANAGER"),
	serviceCategoriesControllers.update,
);
serviceCategoriesRoute.delete(
	"/:id",
	requireRole("OWNER", "ADMIN"),
	serviceCategoriesControllers.remove,
);

export default serviceCategoriesRoute;
