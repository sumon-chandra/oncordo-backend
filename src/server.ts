import app from "./app.js";
import envConfigs from "./configs/env-configs.js";
import AppError from "./utilities/app-error.js";

function main() {
  try {
    app.listen(envConfigs.port || 5000, () => {
      console.log({
        message: `Server is successfully running on http://localhost:5000`,
      });
    });
  } catch (error) {
    console.error({ serverError: error });
    throw AppError.internal("Server connection error.");
  }
}

if (!process.env.VERCEL) {
  main();
}

export default app;
