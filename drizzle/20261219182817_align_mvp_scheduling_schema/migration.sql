CREATE TYPE "booking_status" AS ENUM('CONFIRMED', 'CANCELLED', 'COMPLETED');--> statement-breakpoint
CREATE TABLE "availability_block" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" uuid NOT NULL,
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"reason" varchar(500),
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "availability_block_time_range_check" CHECK ("start_at" < "end_at")
);
--> statement-breakpoint
CREATE TABLE "booking_policy" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" uuid NOT NULL UNIQUE,
	"slot_duration_minutes" integer DEFAULT 60 NOT NULL,
	"minimum_notice_minutes" integer DEFAULT 60 NOT NULL,
	"advance_booking_days" integer DEFAULT 30 NOT NULL,
	"buffer_minutes" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "booking_policy_slot_duration_check" CHECK ("slot_duration_minutes" BETWEEN 5 AND 1440),
	CONSTRAINT "booking_policy_minimum_notice_check" CHECK ("minimum_notice_minutes" >= 0),
	CONSTRAINT "booking_policy_advance_days_check" CHECK ("advance_booking_days" BETWEEN 1 AND 365),
	CONSTRAINT "booking_policy_buffer_check" CHECK ("buffer_minutes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "booking" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" uuid NOT NULL,
	"reference" varchar(64) NOT NULL UNIQUE,
	"customer_name" varchar(255) NOT NULL,
	"customer_email" varchar(255) NOT NULL,
	"customer_phone" varchar(50),
	"start_at" timestamp with time zone NOT NULL,
	"end_at" timestamp with time zone NOT NULL,
	"status" "booking_status" DEFAULT 'CONFIRMED'::"booking_status" NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "booking_time_range_check" CHECK ("start_at" < "end_at")
);
--> statement-breakpoint
CREATE TABLE "business_availability" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" uuid NOT NULL,
	"day_of_week" smallint NOT NULL,
	"start_time" time NOT NULL,
	"end_time" time NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "business_availability_day_of_week_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
	CONSTRAINT "business_availability_time_range_check" CHECK ("start_time" < "end_time")
);
--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "timezone" varchar(64) DEFAULT 'UTC' NOT NULL;--> statement-breakpoint
ALTER TABLE "tenant_membership" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "tenant_membership" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
DROP TYPE "membership_status";--> statement-breakpoint
CREATE TYPE "membership_status" AS ENUM('ACTIVE', 'INVITED', 'SUSPENDED');--> statement-breakpoint
ALTER TABLE "tenant_membership" ALTER COLUMN "status" SET DATA TYPE "membership_status" USING "status"::"membership_status";--> statement-breakpoint
ALTER TABLE "tenant_membership" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"membership_status";--> statement-breakpoint
ALTER TABLE "tenant_membership" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "tenant_role";--> statement-breakpoint
CREATE TYPE "tenant_role" AS ENUM('OWNER', 'ADMIN');--> statement-breakpoint
ALTER TABLE "tenant_membership" ALTER COLUMN "role" SET DATA TYPE "tenant_role" USING "role"::"tenant_role";--> statement-breakpoint
CREATE INDEX "availability_block_tenant_id_start_at_idx" ON "availability_block" ("tenant_id","start_at");--> statement-breakpoint
CREATE INDEX "booking_tenant_id_start_at_idx" ON "booking" ("tenant_id","start_at");--> statement-breakpoint
CREATE INDEX "booking_tenant_id_status_idx" ON "booking" ("tenant_id","status");--> statement-breakpoint
CREATE INDEX "business_availability_tenant_id_day_idx" ON "business_availability" ("tenant_id","day_of_week");--> statement-breakpoint
ALTER TABLE "availability_block" ADD CONSTRAINT "availability_block_tenant_id_tenants_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "booking_policy" ADD CONSTRAINT "booking_policy_tenant_id_tenants_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "booking" ADD CONSTRAINT "booking_tenant_id_tenants_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "business_availability" ADD CONSTRAINT "business_availability_tenant_id_tenants_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE;