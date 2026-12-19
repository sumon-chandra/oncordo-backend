import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const tenantStatusEnum = pgEnum("tenant_status", [
  "ACTIVE",
  "SUSPENDED",
  "CANCELLED",
]);

export const tenants = pgTable("tenants", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  // Public booking page identifier: oncordo.com/s/<slug>
  slug: varchar("slug", { length: 255 }).notNull().unique(),
  // IANA timezone (e.g. "Asia/Dhaka"); all schedule times are interpreted in this zone
  timezone: varchar("timezone", { length: 64 }).notNull().default("UTC"),
  status: tenantStatusEnum("status").notNull().default("ACTIVE"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
