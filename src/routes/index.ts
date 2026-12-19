import { Router } from "express";
import authRoute from "../modules/auth/auth.route.js";
import availabilitiesRoute from "../modules/availabilities/availabilities.route.js";
import availabilityBlocksRoute from "../modules/availability-blocks/availability-blocks.route.js";
import bookingPoliciesRoute from "../modules/booking-policies/booking-policies.route.js";
import bookingsRoute from "../modules/bookings/bookings.route.js";
import publicBookingsRoute from "../modules/public-bookings/public-bookings.route.js";
import tenantsRoute from "../modules/tenants/tenants.route.js";
import usersRoute from "../modules/users/users.route.js";

const mainRouter = Router();

const moduleRoutes = [
	{
		path: "/auth",
		route: authRoute,
	},
	{
		path: "/tenants",
		route: tenantsRoute,
	},
	{
		path: "/users",
		route: usersRoute,
	},
	{
		path: "/booking-policy",
		route: bookingPoliciesRoute,
	},
	{
		path: "/availability",
		route: availabilitiesRoute,
	},
	{
		path: "/availability-blocks",
		route: availabilityBlocksRoute,
	},
	{
		path: "/bookings",
		route: bookingsRoute,
	},
	{
		path: "/public",
		route: publicBookingsRoute,
	},
];

moduleRoutes.forEach((route) => {
	mainRouter.use(route.path, route.route);
});

export default mainRouter;
