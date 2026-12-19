-- Custom SQL migration: PostgreSQL exclusion constraints + drop excluded pre-MVP tables

CREATE EXTENSION IF NOT EXISTS "btree_gist";--> statement-breakpoint

-- Prevent overlapping active bookings for the same tenant using half-open [start_at, end_at) intervals.
ALTER TABLE "booking"
  ADD CONSTRAINT "booking_no_overlapping_active_excl"
  EXCLUDE USING gist (
    "tenant_id" WITH =,
    tstzrange("start_at", "end_at", '[)') WITH &&
  )
  WHERE ("status" <> 'CANCELLED'::"booking_status");--> statement-breakpoint

-- Prevent overlapping active recurring availability intervals for the same tenant and weekday.
ALTER TABLE "business_availability"
  ADD CONSTRAINT "business_availability_no_overlap_excl"
  EXCLUDE USING gist (
    "tenant_id" WITH =,
    "day_of_week" WITH =,
    tsrange('2000-01-01'::date + "start_time", '2000-01-01'::date + "end_time", '[)') WITH &&
  )
  WHERE ("is_active" = true);--> statement-breakpoint

-- Clean up excluded pre-MVP tables and enums if previously pushed to the database.
DROP TABLE IF EXISTS "services";--> statement-breakpoint
DROP TABLE IF EXISTS "service_categories";--> statement-breakpoint
DROP TABLE IF EXISTS "business_profile";--> statement-breakpoint
DROP TYPE IF EXISTS "booking_strategy";--> statement-breakpoint
DROP TYPE IF EXISTS "business_type";
