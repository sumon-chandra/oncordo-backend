import { Router } from "express";
import { requireAuth, requireRole, requireTenant } from "../auth/auth.middleware.js";
import { bookingsControllers } from "./bookings.controller.js";

const bookingsRoute = Router();

bookingsRoute.use(requireAuth, requireTenant, requireRole("OWNER", "ADMIN"));

bookingsRoute.get("/", bookingsControllers.listBookings);
bookingsRoute.get("/:id", bookingsControllers.getBookingById);
bookingsRoute.patch("/:id/reschedule", bookingsControllers.rescheduleBooking);
bookingsRoute.patch("/:id/cancel", bookingsControllers.cancelBooking);
bookingsRoute.patch("/:id/complete", bookingsControllers.completeBooking);

export default bookingsRoute;
