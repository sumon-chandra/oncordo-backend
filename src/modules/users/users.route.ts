import { Router } from "express";
import { requireAuth, requireRole, requireTenant } from "../auth/auth.middleware.js";
import { usersControllers } from "./users.controller.js";

const usersRoute = Router();

usersRoute.use(requireAuth, requireTenant);

usersRoute.get("/", requireRole("OWNER", "ADMIN", "MANAGER", "STAFF"), usersControllers.getAllUsers);
usersRoute.get("/:id", requireRole("OWNER", "ADMIN", "MANAGER", "STAFF"), usersControllers.getUserById);
usersRoute.patch("/:id/role", requireRole("OWNER", "ADMIN"), usersControllers.updateUserRole);

export default usersRoute;
