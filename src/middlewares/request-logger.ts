import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { logger } from "../utilities/logger.js";
import "../modules/auth/auth.interface.js";

const REQUEST_ID_REGEX = /^[a-zA-Z0-9._-]{1,128}$/;

export const requestLogger = (req: Request, res: Response, next: NextFunction) => {
	const incomingId = req.headers["x-request-id"];
	const requestId =
		typeof incomingId === "string" && REQUEST_ID_REGEX.test(incomingId)
			? incomingId
			: crypto.randomUUID();

	req.requestId = requestId;
	res.setHeader("x-request-id", requestId);

	const startedAt = process.hrtime.bigint();

	res.on("finish", () => {
		const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
		const meta = {
			requestId,
			method: req.method,
			path: req.path,
			statusCode: res.statusCode,
			durationMs: Math.round(durationMs * 100) / 100,
			tenantId: req.tenant?.id,
			userId: req.user?.id,
		};

		if (res.statusCode >= 500) {
			logger.error("HTTP request failed", meta);
		} else if (res.statusCode >= 400) {
			logger.warn("HTTP request client error", meta);
		} else {
			logger.info("HTTP request completed", meta);
		}
	});

	next();
};
