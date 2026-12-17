import { Router } from "express";
import {
	requireAuth,
	requireRole,
	requireTenant,
} from "../auth/auth.middleware.js";
import { servicesControllers } from "./services.controller.js";

const servicesRoute = Router();

servicesRoute.use(requireAuth, requireTenant);

servicesRoute.get(
	"/",
	requireRole("OWNER", "ADMIN", "MANAGER", "STAFF"),
	servicesControllers.getAll,
);
servicesRoute.get(
	"/:id",
	requireRole("OWNER", "ADMIN", "MANAGER", "STAFF"),
	servicesControllers.getById,
);
servicesRoute.post(
	"/",
	requireRole("OWNER", "ADMIN", "MANAGER"),
	servicesControllers.create,
);
servicesRoute.patch(
	"/:id",
	requireRole("OWNER", "ADMIN", "MANAGER"),
	servicesControllers.update,
);
servicesRoute.delete(
	"/:id",
	requireRole("OWNER", "ADMIN"),
	servicesControllers.deactivate,
);

export default servicesRoute;
