import { Router } from "express";
import authRoute from "../modules/auth/auth.route.js";
import businessProfilesRoute from "../modules/business-profiles/business-profiles.route.js";
import serviceCategoriesRoute from "../modules/service-categories/service-categories.route.js";
import servicesRoute from "../modules/services/services.route.js";
import tenantsRoute from "../modules/tenants/tenants.route.js";
import usersRoute from "../modules/users/users.route.js";

const mainRouter = Router();

const moduleRoutes = [
	{
		path: "/tenants",
		route: tenantsRoute,
	},
	{
		path: "/auth",
		route: authRoute,
	},
	{
		path: "/users",
		route: usersRoute,
	},
	{
		path: "/business-profile",
		route: businessProfilesRoute,
	},
	{
		path: "/service-categories",
		route: serviceCategoriesRoute,
	},
	{
		path: "/services",
		route: servicesRoute,
	},
];

moduleRoutes.forEach((route) => {
	mainRouter.use(route.path, route.route);
});

export default mainRouter;
