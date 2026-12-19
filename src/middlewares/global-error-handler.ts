import type { NextFunction, Request, Response } from "express";
import status from "http-status";
import envConfigs from "../configs/env-configs.js";
import AppError from "../utilities/app-error.js";
import { logger } from "../utilities/logger.js";

const isMalformedJsonError = (err: unknown): boolean => {
	return (
		err instanceof SyntaxError &&
		"status" in err &&
		(err as { status?: unknown }).status === 400
	);
};

const globalErrorHandler = (
	err: unknown,
	req: Request,
	res: Response,
	_next: NextFunction,
) => {
	let statusCode: number = status.INTERNAL_SERVER_ERROR;
	let message = "Internal Server Error";
	let errors: unknown = null;

	const isProd = envConfigs.nodeEnv === "production";

	if (err instanceof AppError) {
		statusCode = err.statusCode;
		message = err.message;
		errors = err.meta ?? err.code;

		if (!err.isOperational || statusCode >= 500) {
			logger.error("Server AppError", {
				requestId: req.requestId,
				method: req.method,
				path: req.path,
				code: err.code,
				errorMessage: err.message,
				stack: isProd ? undefined : err.stack,
			});
		}
	} else if (isMalformedJsonError(err)) {
		statusCode = status.BAD_REQUEST;
		message = "Invalid JSON payload.";
		errors = "BAD_REQUEST";
	} else if (err instanceof Error) {
		const causeMessage =
			err.cause instanceof Error ? err.cause.message : undefined;
		const detailedMessage = causeMessage
			? `${err.message} — ${causeMessage}`
			: err.message || message;

		logger.error("Unhandled error", {
			requestId: req.requestId,
			method: req.method,
			path: req.path,
			errorName: err.name,
			errorMessage: detailedMessage,
			stack: err.stack,
		});

		message = isProd ? "Internal Server Error" : detailedMessage;
		errors = isProd ? null : (err.stack ?? null);
	} else {
		logger.error("Unhandled non-Error thrown", {
			requestId: req.requestId,
			method: req.method,
			path: req.path,
			errorValue: typeof err === "string" ? err : String(err),
		});

		if (!isProd && typeof err === "string") {
			message = err;
		}
	}

	res.status(statusCode).json({
		success: false,
		message,
		errors,
	});
};

export default globalErrorHandler;
