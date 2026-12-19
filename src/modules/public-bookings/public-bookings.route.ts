import { Router } from "express";
import { publicBookingsControllers } from "./public-bookings.controller.js";

// Unauthenticated endpoints for a business's public booking page (oncordo.com/s/:slug).
const publicBookingsRoute = Router();

publicBookingsRoute.get("/:slug", publicBookingsControllers.getBusiness);
publicBookingsRoute.get("/:slug/availability", publicBookingsControllers.getAvailability);
publicBookingsRoute.post("/:slug/bookings", publicBookingsControllers.createBooking);
publicBookingsRoute.get("/:slug/bookings/:reference", publicBookingsControllers.getBookingByReference);

export default publicBookingsRoute;
