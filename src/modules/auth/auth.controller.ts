import type { Request, Response } from "express";
import status from "http-status";
import AppError from "../../utilities/app-error.js";
import sendResponse from "../../utilities/send-response.js";
import { authServices } from "./auth.service.js";
import "./auth.interface.js";

const forwardAuthCookies = (headers: Headers, res: Response) => {
	const cookies = headers.getSetCookie();
	if (cookies.length > 0) {
		res.setHeader("set-cookie", cookies);
	}
};

const registerWithTenant = async (req: Request, res: Response) => {
	const { headers, response } = await authServices.registerWithTenant(req.body, req.headers);

	forwardAuthCookies(headers, res);

	sendResponse(res, {
		statusCode: status.CREATED,
		success: true,
		message: "User and tenant registered successfully.",
		data: response,
	});
};

const login = async (req: Request, res: Response) => {
	const { headers, response } = await authServices.login(req.body, req.headers);

	forwardAuthCookies(headers, res);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Logged in successfully.",
		data: response,
	});
};

const signInWithGoogle = async (req: Request, res: Response) => {
	const { headers, response } = await authServices.signInWithGoogle(req.body, req.headers);

	forwardAuthCookies(headers, res);

	const message = req.body?.idToken
		? "Signed in with Google successfully."
		: "Google sign-in URL generated successfully.";

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message,
		data: response,
	});
};

const redirectToGoogle = async (req: Request, res: Response) => {
	const callbackURL =
		typeof req.query.callbackURL === "string" ? req.query.callbackURL : undefined;
	const newUserCallbackURL =
		typeof req.query.newUserCallbackURL === "string"
			? req.query.newUserCallbackURL
			: undefined;
	const errorCallbackURL =
		typeof req.query.errorCallbackURL === "string"
			? req.query.errorCallbackURL
			: undefined;

	const { headers, response } = await authServices.signInWithGoogle(
		{
			callbackURL,
			newUserCallbackURL,
			errorCallbackURL,
			disableRedirect: true,
		},
		req.headers,
	);

	forwardAuthCookies(headers, res);

	if (!response.url) {
		throw AppError.internal("Failed to generate Google sign-in URL.");
	}

	res.redirect(response.url);
};

const logout = async (req: Request, res: Response) => {
	const { headers, response } = await authServices.logout(req.headers);

	forwardAuthCookies(headers, res);

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Logged out successfully.",
		data: response,
	});
};

const getMe = async (req: Request, res: Response) => {
	if (!req.user || !req.session) {
		throw AppError.unauthorized("Authentication required.");
	}

	sendResponse(res, {
		statusCode: status.OK,
		success: true,
		message: "Authenticated user retrieved successfully.",
		data: {
			user: req.user,
			session: req.session,
		},
	});
};

export const authControllers = {
	registerWithTenant,
	login,
	signInWithGoogle,
	redirectToGoogle,
	logout,
	getMe,
};
