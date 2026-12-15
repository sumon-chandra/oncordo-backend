import crypto from "node:crypto";
import type { BetterAuthPlugin, Session, User } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as z from "zod";
import { businessTypeEnum } from "../../../db/schema/index.js";
import type {
  BusinessProfileRecord,
  TenantMembershipRecord,
  TenantRecord,
} from "../auth.interface.js";

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const normalizeSlug = (value: string): string => {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

const onboardingBusinessProfileSchema = z.object({
  displayName: z.string().min(1).max(255).optional(),
  businessType: z.enum(businessTypeEnum.enumValues).optional(),
  description: z.string().max(2000).optional(),
  logoUrl: z.string().url().optional(),
  coverImageUrl: z.string().url().optional(),
  email: z.string().email().max(255).optional(),
  phone: z.string().max(50).optional(),
  website: z.string().url().optional(),
});

const signUpWithTenantBodySchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(1),
  image: z.string().optional(),
  tenantName: z.string().min(1),
  tenantSlug: z.string().optional(),
  rememberMe: z.boolean().optional(),
  businessProfile: onboardingBusinessProfileSchema.optional(),
});

interface CreatedUserRecord extends User {
  role: string;
  isActive: string;
}

export const tenantSignupPlugin = () =>
  ({
    id: "tenant-signup",
    schema: {
      tenant: {
        modelName: "tenant",
        fields: {
          name: {
            type: "string",
            required: true,
          },
          slug: {
            type: "string",
            required: true,
            unique: true,
          },
          status: {
            type: "string",
            required: true,
            defaultValue: "ACTIVE",
          },
          createdAt: {
            type: "date",
            required: true,
          },
          updatedAt: {
            type: "date",
            required: true,
          },
        },
      },
      tenantMembership: {
        modelName: "tenantMembership",
        fields: {
          tenantId: {
            type: "string",
            required: true,
            references: {
              model: "tenant",
              field: "id",
              onDelete: "cascade",
            },
          },
          userId: {
            type: "string",
            required: true,
            references: {
              model: "user",
              field: "id",
              onDelete: "cascade",
            },
          },
          role: {
            type: "string",
            required: true,
          },
          status: {
            type: "string",
            required: true,
            defaultValue: "ACTIVE",
          },
          joinedAt: {
            type: "date",
            required: false,
          },
          createdAt: {
            type: "date",
            required: true,
          },
          updatedAt: {
            type: "date",
            required: true,
          },
        },
      },
      businessProfile: {
        modelName: "businessProfile",
        fields: {
          tenantId: {
            type: "string",
            required: true,
            unique: true,
            references: {
              model: "tenant",
              field: "id",
              onDelete: "cascade",
            },
          },
          displayName: {
            type: "string",
            required: true,
          },
          businessType: {
            type: "string",
            required: true,
            defaultValue: "OTHER",
          },
          description: {
            type: "string",
            required: false,
          },
          logoUrl: {
            type: "string",
            required: false,
          },
          coverImageUrl: {
            type: "string",
            required: false,
          },
          email: {
            type: "string",
            required: false,
          },
          phone: {
            type: "string",
            required: false,
          },
          website: {
            type: "string",
            required: false,
          },
          createdAt: {
            type: "date",
            required: true,
          },
          updatedAt: {
            type: "date",
            required: true,
          },
        },
      },
    },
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

          // Single atomic Drizzle/PostgreSQL transaction via ctx.context.adapter.transaction.
          // If user, credential account, tenant, membership, or session fails, every write rolls back.
          const result = await ctx.context.adapter.transaction(
            async (txAdapter) => {
              const existingUser = await txAdapter.findOne<CreatedUserRecord>({
                model: "user",
                where: [{ field: "email", value: normalizedEmail }],
              });

              if (existingUser) {
                throw new APIError("UNPROCESSABLE_ENTITY", {
                  message: "User already exists. Use another email.",
                });
              }

              const existingTenant = await txAdapter.findOne<TenantRecord>({
                model: "tenant",
                where: [{ field: "slug", value: slug }],
              });

              if (existingTenant) {
                throw new APIError("CONFLICT", {
                  message: `A tenant for "${slug}" is already exists.`,
                });
              }

              const now = new Date();

              const createdUser = await txAdapter.create<
                Record<string, unknown>,
                CreatedUserRecord
              >({
                model: "user",
                data: {
                  email: normalizedEmail,
                  name: trimmedName,
                  image: ctx.body.image ?? null,
                  emailVerified: false,
                  role: "OWNER",
                  isActive: "ACTIVE",
                  createdAt: now,
                  updatedAt: now,
                },
              });

              if (!createdUser) {
                throw new APIError("INTERNAL_SERVER_ERROR", {
                  message: "Failed to create user.",
                });
              }

              await txAdapter.create({
                model: "account",
                data: {
                  userId: createdUser.id,
                  providerId: "credential",
                  accountId: createdUser.id,
                  password: hashedPassword,
                  createdAt: now,
                  updatedAt: now,
                },
              });

              const createdTenant = await txAdapter.create<
                Omit<TenantRecord, "id">,
                TenantRecord
              >({
                model: "tenant",
                data: {
                  name: trimmedTenantName,
                  slug,
                  status: "ACTIVE",
                  createdAt: now,
                  updatedAt: now,
                },
              });

              const createdMembership = await txAdapter.create<
                Omit<TenantMembershipRecord, "id">,
                TenantMembershipRecord
              >({
                model: "tenantMembership",
                data: {
                  tenantId: createdTenant.id,
                  userId: createdUser.id,
                  role: "OWNER",
                  status: "ACTIVE",
                  joinedAt: now,
                  createdAt: now,
                  updatedAt: now,
                },
              });

              const profileInput = ctx.body.businessProfile;
              const displayName =
                profileInput?.displayName?.trim() || trimmedTenantName;

              const createdBusinessProfile = await txAdapter.create<
                Omit<BusinessProfileRecord, "id">,
                BusinessProfileRecord
              >({
                model: "businessProfile",
                data: {
                  tenantId: createdTenant.id,
                  displayName,
                  businessType: profileInput?.businessType ?? "OTHER",
                  description: profileInput?.description?.trim() || null,
                  logoUrl: profileInput?.logoUrl?.trim() || null,
                  coverImageUrl: profileInput?.coverImageUrl?.trim() || null,
                  email: profileInput?.email?.trim().toLowerCase() || null,
                  phone: profileInput?.phone?.trim() || null,
                  website: profileInput?.website?.trim() || null,
                  createdAt: now,
                  updatedAt: now,
                },
              });

              const expiresInSeconds =
                ctx.context.sessionConfig.expiresIn ?? 60 * 60 * 24 * 7;
              const expiresAt = new Date(
                now.getTime() + expiresInSeconds * 1000,
              );

              const session = await txAdapter.create<
                Record<string, unknown>,
                Session
              >({
                model: "session",
                data: {
                  userId: createdUser.id,
                  token: crypto.randomBytes(32).toString("base64url"),
                  expiresAt,
                  ipAddress,
                  userAgent,
                  createdAt: now,
                  updatedAt: now,
                },
              });

              if (!session) {
                throw new APIError("INTERNAL_SERVER_ERROR", {
                  message: "Failed to create session.",
                });
              }

              return {
                user: createdUser,
                tenant: createdTenant,
                membership: createdMembership,
                businessProfile: createdBusinessProfile,
                session,
              };
            },
          );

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
            businessProfile: result.businessProfile,
          });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
