import { Router } from "express";
import {
  requireAuth,
  requireRole,
  requireTenant,
} from "../auth/auth.middleware.js";
import { tenantsControllers } from "./tenants.controller.js";

const tenantsRoute = Router();

// Create a new tenant workspace and assign the authenticated creator as OWNER
tenantsRoute.post("/", requireAuth, tenantsControllers.createTenant);

// Authenticated tenant workspace endpoints (public lookup lives under /public/:slug)
tenantsRoute.get(
  "/me",
  requireAuth,
  requireTenant,
  tenantsControllers.getMyTenant,
);
tenantsRoute.patch(
  "/me",
  requireAuth,
  requireTenant,
  requireRole("OWNER", "ADMIN"),
  tenantsControllers.updateMyTenant,
);

export default tenantsRoute;
