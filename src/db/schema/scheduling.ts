import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  time,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { tenants } from "./tenants.js";

/**
 * Scheduling tables.
 *
 * Exclusion constraints (no overlapping availability intervals per weekday, no
 * overlapping active bookings per tenant) cannot be expressed in drizzle-kit and
 * live in a custom SQL migration under drizzle/. Keep the two in sync.
 */

// One row per tenant: fixed slot duration and booking-window rules.
export const bookingPolicies = pgTable(
  "booking_policy",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .unique()
      .references(() => tenants.id, { onDelete: "cascade" }),
    slotDurationMinutes: integer("slot_duration_minutes").default(60).notNull(),
    minimumNoticeMinutes: integer("minimum_notice_minutes").default(60).notNull(),
    advanceBookingDays: integer("advance_booking_days").default(30).notNull(),
    bufferMinutes: integer("buffer_minutes").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    check(
      "booking_policy_slot_duration_check",
      sql`${table.slotDurationMinutes} BETWEEN 5 AND 1440`,
    ),
    check(
      "booking_policy_minimum_notice_check",
      sql`${table.minimumNoticeMinutes} >= 0`,
    ),
    check(
      "booking_policy_advance_days_check",
      sql`${table.advanceBookingDays} BETWEEN 1 AND 365`,
    ),
    check("booking_policy_buffer_check", sql`${table.bufferMinutes} >= 0`),
  ],
);

// Recurring weekly working hours. Multiple intervals per weekday are allowed.
// dayOfWeek: 0 = Sunday ... 6 = Saturday. endTime may be 24:00 (end of day).
export const businessAvailabilities = pgTable(
  "business_availability",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    dayOfWeek: smallint("day_of_week").notNull(),
    startTime: time("start_time").notNull(),
    endTime: time("end_time").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("business_availability_tenant_id_day_idx").on(
      table.tenantId,
      table.dayOfWeek,
    ),
    check(
      "business_availability_day_of_week_check",
      sql`${table.dayOfWeek} BETWEEN 0 AND 6`,
    ),
    check(
      "business_availability_time_range_check",
      sql`${table.startTime} < ${table.endTime}`,
    ),
  ],
);

// Owner-defined periods when the business is unavailable (holidays, maintenance, ...).
export const availabilityBlocks = pgTable(
  "availability_block",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    reason: varchar("reason", { length: 500 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("availability_block_tenant_id_start_at_idx").on(
      table.tenantId,
      table.startAt,
    ),
    check(
      "availability_block_time_range_check",
      sql`${table.startAt} < ${table.endAt}`,
    ),
  ],
);

export const bookingStatusEnum = pgEnum("booking_status", [
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
]);

// Customer reservations. Time ranges are half-open: [startAt, endAt).
export const bookings = pgTable(
  "booking",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    // Unguessable public reference for customer lookup/cancellation links.
    reference: varchar("reference", { length: 64 }).notNull().unique(),
    customerName: varchar("customer_name", { length: 255 }).notNull(),
    customerEmail: varchar("customer_email", { length: 255 }).notNull(),
    customerPhone: varchar("customer_phone", { length: 50 }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    status: bookingStatusEnum("status").default("CONFIRMED").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("booking_tenant_id_start_at_idx").on(table.tenantId, table.startAt),
    index("booking_tenant_id_status_idx").on(table.tenantId, table.status),
    check("booking_time_range_check", sql`${table.startAt} < ${table.endAt}`),
  ],
);
