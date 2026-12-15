import { Router } from "express";
import {
	requireAuth,
	requireRole,
	requireTenant,
} from "../auth/auth.middleware.js";
import { businessProfilesControllers } from "./business-profiles.controller.js";

const businessProfilesRoute = Router();

businessProfilesRoute.use(requireAuth, requireTenant);

businessProfilesRoute.get("/", businessProfilesControllers.getMyBusinessProfile);
businessProfilesRoute.patch(
	"/",
	requireRole("OWNER", "ADMIN"),
	businessProfilesControllers.updateMyBusinessProfile,
);

export default businessProfilesRoute;
