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

// Public lookup so clients can resolve tenantId from a URL slug before login/registration
tenantsRoute.get("/slug/:slug", tenantsControllers.getTenantBySlug);

// Authenticated tenant workspace endpoints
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
