import { Router } from "express";
import { authControllers } from "./auth.controller.js";
import { requireAuth } from "./auth.middleware.js";

const authRoute = Router();

authRoute.post("/register-tenant", authControllers.registerWithTenant);
authRoute.post("/login", authControllers.login);
authRoute.get("/google", authControllers.redirectToGoogle);
authRoute.post("/google", authControllers.signInWithGoogle);
authRoute.post("/logout", requireAuth, authControllers.logout);
authRoute.get("/me", requireAuth, authControllers.getMe);

export default authRoute;
