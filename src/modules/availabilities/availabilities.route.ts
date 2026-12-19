import { Router } from "express";
import { requireAuth, requireRole, requireTenant } from "../auth/auth.middleware.js";
import { availabilitiesControllers } from "./availabilities.controller.js";

const availabilitiesRoute = Router();

availabilitiesRoute.use(requireAuth, requireTenant, requireRole("OWNER", "ADMIN"));

availabilitiesRoute.get("/", availabilitiesControllers.getAvailability);
availabilitiesRoute.put("/", availabilitiesControllers.replaceAvailability);

export default availabilitiesRoute;
