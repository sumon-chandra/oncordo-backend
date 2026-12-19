import crypto from "node:crypto";
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { eq } from "drizzle-orm";
import * as z from "zod";
import { db } from "../../../db/index.js";
import {
  accounts,
  bookingPolicies,
  sessions,
  tenantMemberships,
  tenants,
  users,
} from "../../../db/schema/index.js";
import { isValidTimeZone } from "../../../utilities/time-zone.js";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const normalizeSlug = (value: string): string => {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const signUpWithTenantBodySchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(1),
  image: z.string().optional(),
  tenantName: z.string().min(1),
  tenantSlug: z.string().optional(),
  tenantDescription: z.string().max(2000).optional(),
  timezone: z.string().max(64).optional(),
  rememberMe: z.boolean().optional(),
});

class SignupInternalError extends Error {}

/**
 * Registers an owner account together with their business workspace:
 * user + credential account + tenant + OWNER membership + default booking
 * policy + session, all in one PostgreSQL transaction.
 */
export const tenantSignupPlugin = () =>
  ({
    id: "tenant-signup",
    endpoints: {
      signUpWithTenant: createAuthEndpoint(
        "/register-tenant",
        {
          method: "POST",
          body: signUpWithTenantBodySchema,
        },
        async (ctx) => {
          if (!ctx.context.options.emailAndPassword?.enabled) {
            throw new APIError("BAD_REQUEST", {
              message: "Email and password authentication is not enabled.",
            });
          }

          const trimmedName = ctx.body.name.trim();
          const normalizedEmail = ctx.body.email.trim().toLowerCase();
          const trimmedTenantName = ctx.body.tenantName.trim();
          const description = ctx.body.tenantDescription?.trim() || null;
          const timezone = ctx.body.timezone?.trim() || "UTC";

          if (!trimmedName) {
            throw new APIError("BAD_REQUEST", {
              message: "User name cannot be empty.",
            });
          }

          if (!trimmedTenantName) {
            throw new APIError("BAD_REQUEST", {
              message: "Tenant name cannot be empty.",
            });
          }

          if (!isValidTimeZone(timezone)) {
            throw new APIError("BAD_REQUEST", {
              message: "timezone must be a valid IANA timezone, e.g. Asia/Dhaka.",
            });
          }

          const minPasswordLength =
            ctx.context.options.emailAndPassword?.minPasswordLength ?? 8;
          const maxPasswordLength =
            ctx.context.options.emailAndPassword?.maxPasswordLength ?? 128;

          if (ctx.body.password.length < minPasswordLength) {
            throw new APIError("BAD_REQUEST", {
              message: `Password must be at least ${minPasswordLength} characters.`,
            });
          }

          if (ctx.body.password.length > maxPasswordLength) {
            throw new APIError("BAD_REQUEST", {
              message: `Password must be at most ${maxPasswordLength} characters.`,
            });
          }

          const slug = normalizeSlug(ctx.body.tenantSlug ?? trimmedTenantName);
          if (slug.length < 2 || slug.length > 100 || !SLUG_REGEX.test(slug)) {
            throw new APIError("BAD_REQUEST", {
              message:
                "Tenant slug must be 2–100 lowercase alphanumeric characters or hyphens.",
            });
          }

          // Hash before opening the DB transaction so slow crypto never holds a DB lock
          const hashedPassword = await ctx.context.password.hash(
            ctx.body.password,
          );

          const ipAddress =
            ctx.request?.headers
              .get("x-forwarded-for")
              ?.split(",")[0]
              ?.trim() ||
            ctx.request?.headers.get("x-real-ip") ||
            null;
          const userAgent = ctx.request?.headers.get("user-agent") || null;

          const expiresInSeconds =
            ctx.context.sessionConfig.expiresIn ?? 60 * 60 * 24 * 7;

          let result;
          try {
            result = await db.transaction(async (tx) => {
              const [existingUser] = await tx
                .select({ id: users.id })
                .from(users)
                .where(eq(users.email, normalizedEmail))
                .limit(1);

              if (existingUser) {
                throw new APIError("UNPROCESSABLE_ENTITY", {
                  message: "User already exists. Use another email.",
                });
              }

              const [existingTenant] = await tx
                .select({ id: tenants.id })
                .from(tenants)
                .where(eq(tenants.slug, slug))
                .limit(1);

              if (existingTenant) {
                throw new APIError("CONFLICT", {
                  message: `A business with slug "${slug}" already exists.`,
                });
              }

              const now = new Date();

              const [user] = await tx
                .insert(users)
                .values({
                  email: normalizedEmail,
                  name: trimmedName,
                  image: ctx.body.image ?? null,
                  emailVerified: false,
                  role: "OWNER",
                  isActive: "ACTIVE",
                })
                .returning();

              if (!user) throw new SignupInternalError("Failed to create user.");

              await tx.insert(accounts).values({
                userId: user.id,
                providerId: "credential",
                accountId: user.id,
                password: hashedPassword,
              });

              const [tenant] = await tx
                .insert(tenants)
                .values({
                  name: trimmedTenantName,
                  slug,
                  description,
                  timezone,
                  status: "ACTIVE",
                })
                .returning();

              if (!tenant) throw new SignupInternalError("Failed to create tenant.");

              const [membership] = await tx
                .insert(tenantMemberships)
                .values({
                  tenantId: tenant.id,
                  userId: user.id,
                  role: "OWNER",
                  status: "ACTIVE",
                  joinedAt: now,
                })
                .returning();

              const [bookingPolicy] = await tx
                .insert(bookingPolicies)
                .values({ tenantId: tenant.id })
                .returning();

              const [session] = await tx
                .insert(sessions)
                .values({
                  userId: user.id,
                  token: crypto.randomBytes(32).toString("base64url"),
                  expiresAt: new Date(now.getTime() + expiresInSeconds * 1000),
                  ipAddress,
                  userAgent,
                })
                .returning();

              if (!session) throw new SignupInternalError("Failed to create session.");

              return { user, tenant, membership, bookingPolicy, session };
            });
          } catch (err) {
            if (err instanceof SignupInternalError) {
              throw new APIError("INTERNAL_SERVER_ERROR", { message: err.message });
            }
            throw err;
          }

          await setSessionCookie(
            ctx,
            {
              session: result.session,
              user: result.user,
            },
            ctx.body.rememberMe === false,
          );

          return ctx.json({
            token: result.session.token,
            user: result.user,
            tenant: result.tenant,
            membership: result.membership,
            bookingPolicy: result.bookingPolicy,
          });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
