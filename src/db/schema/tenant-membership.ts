import {
  index,
  pgEnum,
  pgTable,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";
import { users } from "./users.js";

export const tenantRoleEnum = pgEnum("tenant_role", [
  "OWNER",
  "ADMIN",
  "MANAGER",
  "STAFF",
]);

export const membershipStatusEnum = pgEnum("membership_status", [
  "ACTIVE",
  "SUSPENDED",
  "REVOKED",
]);

export const tenantMemberships = pgTable(
  "tenant_membership",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: tenantRoleEnum("role").notNull(),
    status: membershipStatusEnum("status").default("ACTIVE").notNull(),
    joinedAt: timestamp("joined_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("tenant_membership_tenant_id_user_id_unique").on(
      table.tenantId,
      table.userId,
    ),
    index("tenant_membership_user_id_status_idx").on(
      table.userId,
      table.status,
    ),
  ],
);
