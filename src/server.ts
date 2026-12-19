import app from "./app.js";
import envConfigs from "./configs/env-configs.js";
import { closeDatabase } from "./db/index.js";
import AppError from "./utilities/app-error.js";
import { logger } from "./utilities/logger.js";

function main() {
  try {
    const port = Number(envConfigs.port) || 5000;
    const server = app.listen(port, () => {
      logger.info("Server started", {
        port,
        nodeEnv: envConfigs.nodeEnv,
      });
    });

    const shutdown = (signal: string) => {
      logger.info("Shutdown signal received", { signal });
      server.close(async () => {
        try {
          await closeDatabase();
          logger.info("Database connections closed");
          process.exit(0);
        } catch (err) {
          logger.error("Error while closing database", {
            errorMessage: err instanceof Error ? err.message : String(err),
          });
          process.exit(1);
        }
      });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (error) {
    logger.error("Failed to start server", {
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw AppError.internal("Server connection error.");
  }
}

if (!process.env.VERCEL) {
  main();
}

export default app;
