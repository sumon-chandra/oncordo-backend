import { Router } from "express";
import { requireAuth, requireRole, requireTenant } from "../auth/auth.middleware.js";
import { bookingPoliciesControllers } from "./booking-policies.controller.js";

const bookingPoliciesRoute = Router();

bookingPoliciesRoute.use(requireAuth, requireTenant, requireRole("OWNER", "ADMIN"));

bookingPoliciesRoute.get("/", bookingPoliciesControllers.getBookingPolicy);
bookingPoliciesRoute.patch("/", bookingPoliciesControllers.updateBookingPolicy);

export default bookingPoliciesRoute;
