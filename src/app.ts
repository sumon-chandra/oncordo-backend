import cors from "cors";
import express, { type Request, type Response } from "express";
import { toNodeHandler } from "better-auth/node";
import status from "http-status";
import envConfigs from "./configs/env-configs.js";
import { checkDatabaseConnection } from "./db/index.js";
import globalErrorHandler from "./middlewares/global-error-handler.js";
import notFoundHandler from "./middlewares/not-found.js";
import { requestLogger } from "./middlewares/request-logger.js";
import { auth } from "./modules/auth/auth.config.js";
import mainRouter from "./routes/index.js";

const app = express();

app.set("trust proxy", 1);
app.use(requestLogger);

app.use(
	cors({
		origin: envConfigs.clientUrl,
		credentials: true,
	}),
);

// Mount Better Auth handler BEFORE express.json() so it can read the raw request stream
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json({ limit: "1mb" }));

app.get("/", (_req: Request, res: Response) => {
	res.status(status.OK).json({
		success: true,
		message: "Welcome to the Oncordo API.",
	});
});

app.get("/health", async (_req: Request, res: Response) => {
	const dbHealthy = await checkDatabaseConnection();
	res.status(dbHealthy ? status.OK : status.SERVICE_UNAVAILABLE).json({
		success: dbHealthy,
		status: dbHealthy ? "ok" : "degraded",
		database: dbHealthy ? "connected" : "disconnected",
		timestamp: new Date().toISOString(),
	});
});

app.use("/api/v1/", mainRouter);
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
