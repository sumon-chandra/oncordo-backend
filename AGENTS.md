# Oncordo Server — Agent Guidelines

Oncordo is a multi-tenant scheduling and booking backend (modular monolith) for physical service-based businesses (indoor sports facilities, training centers, etc.).

## MVP Domain & Architecture Rules

Preserve these core MVP decisions—do not introduce excluded concepts (services, service categories, staff/resources, payments, or customer accounts) unless explicitly requested:

- **Shared-database multi-tenancy:** `Tenant` is the central business boundary (`tenants` table, `tenantId` FK). Public business metadata (`name`, `description`, `slug`, `timezone`) lives directly on `tenants`—there is no separate `BusinessProfile` table.
- **Exclusive booking capacity:** At most one active (`status <> 'CANCELLED'`) booking may occupy a tenant's time at once.
- **Fixed tenant-controlled duration:** Each tenant configures its own `slotDurationMinutes` via `BookingPolicy`. Clients only submit `startAt`; the server always computes `endAt`.
- **Dynamic slot calculation:** Candidate slots are calculated on the fly from `BusinessAvailability` (recurring weekly hours, multiple non-overlapping intervals per weekday), `BookingPolicy`, `AvailabilityBlock`, and active `Booking` rows—never stored as individual slot rows.
- **Half-open time intervals:** All bookings, blocks, and working intervals use `[start, end)` semantics (e.g., `10:00–11:00` does not overlap `11:00–12:00`).
- **Double-booking & block-conflict protection:**
  - Always serialize booking creation/rescheduling and availability-block creation per tenant inside a DB transaction using `lockTenantForScheduling(tx, tenantId)` from `src/db/locks.ts` (`SELECT ... FOR UPDATE` on `tenants`).
  - Reject new `AvailabilityBlock` records that overlap any existing active booking.
  - PostgreSQL GiST exclusion constraints (`booking_no_overlapping_active_excl`, `business_availability_no_overlap_excl` via `btree_gist`) enforce non-overlap at the database level; translate SQLSTATE `23P01` (`EXCLUSION_VIOLATION`) into a `409 CONFLICT` `AppError`.
- **Core models (7 domain models + Better Auth tables):**
  - `users` (+ Better Auth `sessions`, `accounts`, `verifications`)
  - `tenants`
  - `tenant_membership` (`OWNER` / `ADMIN`; `ACTIVE` / `INVITED` / `SUSPENDED`)
  - `booking_policy` (1:1 with `tenants`)
  - `business_availability`
  - `availability_block`
  - `booking` (with unguessable public `reference` for customer lookup; `CONFIRMED` / `CANCELLED` / `COMPLETED`)

## Tech Stack & Version Gotchas

- **Runtime & Package Manager:** Bun (`bun.lock`). Use `bun` / `bun run` / `bun add`, not `npm` or `yarn`.
- **Language & Modules:** TypeScript (`5.8.x`), ESM (`"type": "module"`). **Always include `.js` extensions on relative imports** inside `src/` (e.g., `import { tenantsServices } from "./tenants.service.js"`).
- **Framework:** Express 5 (`express@5.1.0`). Rejected promises from `async` route handlers automatically forward to `globalErrorHandler`—do not wrap handlers in a manual `catchAsync` helper.
- **Database & ORM:** PostgreSQL with **Drizzle ORM 1.0 RC** (`drizzle-orm`, `drizzle-kit`, `postgres`).
  - Schemas live under `src/db/schema/` and are re-exported from `src/db/schema/index.ts`; relations live in `src/db/schema/relations.ts`.
  - Database client singleton is `db` exported from `src/db/index.ts` (along with `Database`, `Transaction`, `DbClient` types).
  - Generate migrations via `bun run db:generate -- --name <name>`. For PostgreSQL features Drizzle cannot model (such as `EXCLUDE USING gist` constraints), generate a custom migration via `bunx drizzle-kit generate --custom --name <name>`.
- **Authentication:** Better Auth (`better-auth` + `@better-auth/drizzle-adapter`) mounted at `/api/auth/*splat` before `express.json()`, with custom owner+tenant onboarding via `src/modules/auth/plugins/tenant-signup.plugin.ts`. Credentials live in Better Auth's `accounts` table (`password` column).
- **Validation:** Zod v4 (`zod`) parsed through `parseWithSchema` (`src/utilities/parse-with-schema.ts`).

## Verified Commands

| Task | Command |
| :--- | :--- |
| Start dev server (watch) | `bun run dev` |
| Typecheck | `bun run typecheck` |
| Strict typecheck | `bun run check` |
| Run tests | `bun test` |
| Preview Drizzle migration SQL | `bunx drizzle-kit generate --explain` |
| Generate DB migration | `bun run db:generate` |
| Apply DB migrations | `bun run db:migrate` |
| Open Drizzle Studio | `bun run db:studio` |

## Directory Structure & Conventions

```text
src/
├── app.ts                      # Express app setup, Better Auth mount, /api/v1/, globalErrorHandler
├── server.ts                   # Entrypoint (starts HTTP listener)
├── configs/env-configs.ts      # Centralized dotenv configuration
├── db/
│   ├── index.ts                # postgres.js client + Drizzle db singleton
│   ├── locks.ts                # Tenant row locking & Postgres error helpers
│   └── schema/                 # Drizzle table definitions and relations.ts
├── middlewares/                # Express middlewares (global-error-handler.ts)
├── modules/<feature>/          # Feature modules (route, controller, service, interface)
├── routes/index.ts             # Central router mounting all feature modules
└── utilities/                  # Shared helpers (app-error.ts, send-response.ts, parse-with-schema.ts, time-zone.ts)
drizzle/                        # Generated Drizzle SQL migrations and snapshots
```

- **File Naming:**
  - Feature modules: `src/modules/<plural-feature>/<plural-feature>.{route,controller,service,interface}.ts`
  - Shared files (`configs/`, `middlewares/`, `utilities/`, `db/`): `kebab-case.ts`
- **Layering:**
  - `*.route.ts`: Declares Express `Router` endpoints, attaches auth/tenant/role middlewares, and exports default router. Registered in `src/routes/index.ts` under `moduleRoutes`.
  - `*.controller.ts`: Parses request context, calls service, responds via `sendResponse` + `http-status`. Exports a grouped object (`export const <feature>Controllers = { ... }`).
  - `*.service.ts`: Holds validation, business logic, transactions, and Drizzle `db` queries. Exports a grouped object (`export const <feature>Services = { ... }`).
  - `*.interface.ts`: Feature-specific TypeScript types and DTO interfaces.
- **Responses & Errors:**
  - Always return success payloads through `sendResponse(res, { statusCode, success: true, message, data })` using `http-status` constants.
  - Always throw `AppError` (from `src/utilities/app-error.ts`) for expected operational errors (`notFound`, `badRequest`, `unauthorized`, `forbidden`, `conflict`, `internal`). Never send ad-hoc error JSON directly from controllers or services.

## Non-Negotiable Guardrails

1. **Multi-Tenant Isolation:** Every tenant-owned table must reference `tenantId`, and every query/mutation on tenant data must explicitly scope by `tenantId`. Never allow cross-tenant reads or writes.
2. **Sensitive Data:** Never return password hashes, session tokens (outside login/register responses), or secrets in API responses or logs.
3. **Environment & Secrets:** Never read, print, or commit `.env`. Document any new environment variables in `.env.example` and expose them via `src/configs/env-configs.ts`.
4. **Database Safety:** Never run destructive database resets or apply migrations containing `DROP` statements without explicit user confirmation.
5. **Generated Files:** Never manually edit Drizzle `snapshot.json` files under `drizzle/` (only edit custom migration `.sql` files created via `drizzle-kit generate --custom`).
