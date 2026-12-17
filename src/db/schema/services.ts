import {
  boolean,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

export const bookingStrategyEnum = pgEnum("booking_strategy", [
  "FIXED_SLOT",
  "FLEXIBLE_DURATION",
  "GROUP_SESSION",
]);

export const serviceCategories = pgTable(
  "service_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("service_categories_tenant_id_name_unique").on(
      table.tenantId,
      table.name,
    ),
    unique("service_categories_tenant_id_id_unique").on(
      table.tenantId,
      table.id,
    ),
    index("service_categories_tenant_id_is_active_idx").on(
      table.tenantId,
      table.isActive,
    ),
  ],
);

export const services = pgTable(
  "services",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id").references(() => serviceCategories.id, {
      onDelete: "set null",
    }),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    bookingStrategy: bookingStrategyEnum("booking_strategy").notNull(),
    durationMinutes: integer("duration_minutes"),
    basePrice: numeric("base_price", { precision: 12, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull(),
    defaultCapacity: integer("default_capacity"),
    requiresStaff: boolean("requires_staff").default(false).notNull(),
    requiresResource: boolean("requires_resource").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("services_tenant_id_id_unique").on(table.tenantId, table.id),
    index("services_tenant_id_is_active_idx").on(
      table.tenantId,
      table.isActive,
    ),
    index("services_tenant_id_category_id_idx").on(
      table.tenantId,
      table.categoryId,
    ),
  ],
);
