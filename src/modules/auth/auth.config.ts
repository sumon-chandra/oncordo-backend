import crypto from "node:crypto";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import envConfigs from "../../configs/env-configs.js";
import { db } from "../../db/index.js";
import * as schema from "../../db/schema/index.js";
import { tenantSignupPlugin } from "./plugins/tenant-signup.plugin.js";

export const auth = betterAuth({
  secret: envConfigs.betterAuthSecret,
  baseURL: envConfigs.betterAuthUrl,
  trustedOrigins: [envConfigs.clientUrl],
  plugins: [tenantSignupPlugin()],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema,
    usePlural: true,
    transaction: true,
  }),
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },
  socialProviders: {
    google: {
      clientId: envConfigs.google.clientID,
      clientSecret: envConfigs.google.clientSecret,
    },
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "CUSTOMER",
        input: false,
      },
      isActive: {
        type: "string",
        required: false,
        defaultValue: "ACTIVE",
        input: false,
      },
    },
  },
  advanced: {
    database: {
      generateId: () => crypto.randomUUID(),
    },
  },
});

export type BetterAuthInstance = typeof auth;
