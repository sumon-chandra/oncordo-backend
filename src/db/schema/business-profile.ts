import {
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

export const businessTypeEnum = pgEnum("business_type", [
  "INDOOR_SPORTS",
  "TRAINING_CENTER",
  "FITNESS_STUDIO",
  "COACHING_INSTITUTE",
  "OTHER",
]);

export const businessProfiles = pgTable("business_profile", {
  id: uuid("id").defaultRandom().primaryKey(),
  tenantId: uuid("tenant_id")
    .notNull()
    .unique()
    .references(() => tenants.id, { onDelete: "cascade" }),
  displayName: varchar("display_name", { length: 255 }).notNull(),
  businessType: businessTypeEnum("business_type").default("OTHER").notNull(),
  description: text("description"),
  logoUrl: text("logo_url"),
  coverImageUrl: text("cover_image_url"),
  email: varchar("email", { length: 255 }),
  phone: varchar("phone", { length: 50 }),
  website: text("website"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});
