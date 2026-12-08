CREATE TYPE "membership_status" AS ENUM('ACTIVE', 'SUSPENDED', 'REVOKED');--> statement-breakpoint
CREATE TYPE "tenant_role" AS ENUM('OWNER', 'ADMIN', 'MANAGER', 'STAFF');--> statement-breakpoint
CREATE TABLE "tenant_membership" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"tenant_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "tenant_role" NOT NULL,
	"status" "membership_status" DEFAULT 'ACTIVE'::"membership_status" NOT NULL,
	"joined_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_membership_tenant_id_user_id_unique" UNIQUE("tenant_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_tenant_id_tenants_id_fkey";--> statement-breakpoint
DROP INDEX "users_tenant_id_idx";--> statement-breakpoint
ALTER TABLE "tenants" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "tenants" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
DROP TYPE "tenant_status";--> statement-breakpoint
CREATE TYPE "tenant_status" AS ENUM('ACTIVE', 'SUSPENDED', 'CANCELLED');--> statement-breakpoint
ALTER TABLE "tenants" ALTER COLUMN "status" SET DATA TYPE "tenant_status" USING "status"::"tenant_status";--> statement-breakpoint
ALTER TABLE "tenants" ALTER COLUMN "status" SET DEFAULT 'ACTIVE'::"tenant_status";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" DROP DEFAULT;--> statement-breakpoint
DROP TYPE "user_role";--> statement-breakpoint
CREATE TYPE "user_role" AS ENUM('OWNER', 'SUPER_ADMIN', 'ADMIN', 'STAFF', 'CUSTOMER');--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DATA TYPE "user_role" USING "role"::"user_role";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "role" SET DEFAULT 'CUSTOMER'::"user_role";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "is_active" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "is_active" DROP DEFAULT;--> statement-breakpoint
DROP TYPE "user_status";--> statement-breakpoint
CREATE TYPE "user_status" AS ENUM('ACTIVE', 'INACTIVE', 'BLOCKED');--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "is_active" SET DATA TYPE "user_status" USING "is_active"::"user_status";--> statement-breakpoint
ALTER TABLE "users" ALTER COLUMN "is_active" SET DEFAULT 'ACTIVE'::"user_status";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "tenant_id";--> statement-breakpoint
CREATE INDEX "tenant_membership_user_id_status_idx" ON "tenant_membership" ("user_id","status");--> statement-breakpoint
ALTER TABLE "tenant_membership" ADD CONSTRAINT "tenant_membership_tenant_id_tenants_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "tenant_membership" ADD CONSTRAINT "tenant_membership_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;