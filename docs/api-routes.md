# Oncordo API Routes & Sample Payloads

Complete reference of every route across all modules in `oncordo-server`, including authentication requirements, parameters, validation constraints, and realistic dummy request/response payloads.

---

## General Information

- **Base URL:** `http://localhost:3000`
- **API Prefix:** `/api/v1`
- **Better Auth Mount:** `/api/auth/*` (handled directly by Better Auth before `express.json()`)
- **Content-Type:** `application/json`
- **Authentication:** Cookie-based session managed by Better Auth (`Cookie: better-auth.session_token=<token>`). Auth endpoints automatically set/clear session cookies via `Set-Cookie`.
- **Multi-Tenant Header (Optional):** For endpoints requiring tenant context (`requireTenant`), pass `x-tenant-id: <tenant-uuid>` to target a specific workspace. If omitted, the server resolves the user's earliest active tenant membership.
- **Request Tracing Header (Optional):** `x-request-id` (forwarded if valid, otherwise auto-generated on the response).

### Standard Success Envelope

All `/api/v1/*` JSON endpoints return:

```json
{
  "success": true,
  "message": "Human-readable status message.",
  "data": {}
}
```

### Standard Error Envelope

All operational and validation errors return:

```json
{
  "success": false,
  "message": "Human-readable error description.",
  "errors": "VALIDATION_ERROR"
}
```

*(For validation errors or conflict metadata, `errors` may be an object or array of field details.)*

---

## Route Summary

| Module | Method | Endpoint | Auth / Role |
| :--- | :--- | :--- | :--- |
| **System** | `GET` | `/` | Public |
| **System** | `GET` | `/health` | Public |
| **Better Auth** | `ALL` | `/api/auth/*` | Better Auth managed |
| **Auth** | `POST` | `/api/v1/auth/register-tenant` | Public |
| **Auth** | `POST` | `/api/v1/auth/login` | Public |
| **Auth** | `GET` | `/api/v1/auth/google` | Public |
| **Auth** | `POST` | `/api/v1/auth/google` | Public |
| **Auth** | `POST` | `/api/v1/auth/logout` | `requireAuth` |
| **Auth** | `GET` | `/api/v1/auth/me` | `requireAuth` |
| **Tenants** | `POST` | `/api/v1/tenants` | `requireAuth` |
| **Tenants** | `GET` | `/api/v1/tenants/me` | `requireAuth`, `requireTenant` |
| **Tenants** | `PATCH` | `/api/v1/tenants/me` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Users** | `GET` | `/api/v1/users` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Users** | `GET` | `/api/v1/users/:id` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Users** | `PATCH` | `/api/v1/users/:id/role` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Booking Policies** | `GET` | `/api/v1/booking-policy` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Booking Policies** | `PATCH` | `/api/v1/booking-policy` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Availabilities** | `GET` | `/api/v1/availability` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Availabilities** | `PUT` | `/api/v1/availability` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Availability Blocks** | `GET` | `/api/v1/availability-blocks` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Availability Blocks** | `POST` | `/api/v1/availability-blocks` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Availability Blocks** | `DELETE` | `/api/v1/availability-blocks/:id` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Bookings** | `GET` | `/api/v1/bookings` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Bookings** | `GET` | `/api/v1/bookings/:id` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Bookings** | `PATCH` | `/api/v1/bookings/:id/reschedule` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Bookings** | `PATCH` | `/api/v1/bookings/:id/cancel` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Bookings** | `PATCH` | `/api/v1/bookings/:id/complete` | `requireAuth`, `requireTenant`, `OWNER \| ADMIN` |
| **Public Bookings** | `GET` | `/api/v1/public/:slug` | Public |
| **Public Bookings** | `GET` | `/api/v1/public/:slug/availability` | Public |
| **Public Bookings** | `POST` | `/api/v1/public/:slug/bookings` | Public |
| **Public Bookings** | `GET` | `/api/v1/public/:slug/bookings/:reference` | Public |

---

## System & Health Routes (`src/app.ts`)

### 1. API Welcome
- **Endpoint:** `GET /`
- **Auth:** Public

**Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Welcome to the Oncordo API."
}
```

---

### 2. Health Check
- **Endpoint:** `GET /health`
- **Auth:** Public

**Response (`200 OK` when DB is reachable, `503 Service Unavailable` when degraded):**
```json
{
  "success": true,
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-12-20T06:00:00.000Z"
}
```

---

### 3. Better Auth Native Handler
- **Endpoint:** `ALL /api/auth/*splat`
- **Auth:** Managed by Better Auth
- **Notes:** Direct mount of Better Auth (including `POST /api/auth/register-tenant` via `tenantSignupPlugin`, `POST /api/auth/sign-in/email`, `POST /api/auth/sign-in/social`, `GET /api/auth/callback/google`, `POST /api/auth/sign-out`, and `GET /api/auth/get-session`). Standard application clients should use the wrapped `/api/v1/auth/*` endpoints below.

---

## Module 1: Auth (`/api/v1/auth`)

Source: `src/modules/auth/auth.route.ts`

### 1.1 Register Owner & Tenant Workspace
Creates the user, credential account, tenant workspace, `OWNER` membership, default booking policy, and session atomically in one transaction. Sets session cookie.

- **Endpoint:** `POST /api/v1/auth/register-tenant`
- **Auth:** Public
- **Required Fields:** `name`, `email`, `password` (8–128 chars), `tenantName`
- **Optional Fields:** `tenantSlug` (2–100 lowercase alphanumeric + hyphens; derived from `tenantName` if omitted), `tenantDescription` (max 2000 chars), `timezone` (valid IANA timezone, default `"UTC"`), `image`, `rememberMe`

**Sample Request Body:**
```json
{
  "name": "Arafat Rahman",
  "email": "arafat@dhakabadminton.com",
  "password": "StrongPassword123!",
  "tenantName": "Dhaka Indoor Badminton Arena",
  "tenantSlug": "dhaka-badminton-arena",
  "tenantDescription": "Air-conditioned wooden-floor indoor badminton court in Banani.",
  "timezone": "Asia/Dhaka",
  "image": "https://cdn.example.com/avatars/arafat.png",
  "rememberMe": true
}
```

**Sample Response (`201 Created`):**
```json
{
  "success": true,
  "message": "User and tenant registered successfully.",
  "data": {
    "token": "x9K2mP7qR4sT8vW1yZ3bC5dF6gH0jL2nM4pQ6rS8tU0",
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Arafat Rahman",
      "email": "arafat@dhakabadminton.com",
      "emailVerified": false,
      "image": "https://cdn.example.com/avatars/arafat.png",
      "role": "OWNER",
      "isActive": "ACTIVE",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    },
    "tenant": {
      "id": "22222222-2222-4222-8222-222222222222",
      "name": "Dhaka Indoor Badminton Arena",
      "description": "Air-conditioned wooden-floor indoor badminton court in Banani.",
      "slug": "dhaka-badminton-arena",
      "timezone": "Asia/Dhaka",
      "status": "ACTIVE",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    },
    "membership": {
      "id": "33333333-3333-4333-8333-333333333333",
      "tenantId": "22222222-2222-4222-8222-222222222222",
      "userId": "11111111-1111-4111-8111-111111111111",
      "role": "OWNER",
      "status": "ACTIVE",
      "joinedAt": "2026-12-20T06:00:00.000Z",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    },
    "bookingPolicy": {
      "id": "44444444-4444-4444-8444-444444444444",
      "tenantId": "22222222-2222-4222-8222-222222222222",
      "slotDurationMinutes": 60,
      "minimumNoticeMinutes": 60,
      "advanceBookingDays": 30,
      "bufferMinutes": 0,
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    }
  }
}
```

---

### 1.2 Login with Email & Password
- **Endpoint:** `POST /api/v1/auth/login`
- **Auth:** Public
- **Required Fields:** `email`, `password`
- **Optional Fields:** `rememberMe`, `callbackURL`

**Sample Request Body:**
```json
{
  "email": "arafat@dhakabadminton.com",
  "password": "StrongPassword123!",
  "rememberMe": true
}
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Logged in successfully.",
  "data": {
    "redirect": false,
    "token": "x9K2mP7qR4sT8vW1yZ3bC5dF6gH0jL2nM4pQ6rS8tU0",
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Arafat Rahman",
      "email": "arafat@dhakabadminton.com",
      "emailVerified": false,
      "image": "https://cdn.example.com/avatars/arafat.png",
      "role": "OWNER",
      "isActive": "ACTIVE",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    }
  }
}
```

---

### 1.3 Redirect to Google OAuth
Browser-friendly redirect endpoint that forwards cookies and redirects (`302 Found`) to Google's OAuth consent screen.

- **Endpoint:** `GET /api/v1/auth/google`
- **Auth:** Public
- **Optional Query Params:**
  - `callbackURL` (e.g. `http://localhost:5173/dashboard`)
  - `newUserCallbackURL` (e.g. `http://localhost:5173/onboarding`)
  - `errorCallbackURL` (e.g. `http://localhost:5173/login?error=oauth`)

**Sample Request:**
```http
GET /api/v1/auth/google?callbackURL=http://localhost:5173/dashboard
```

**Sample Response (`302 Found`):**
```http
HTTP/1.1 302 Found
Location: https://accounts.google.com/o/oauth2/v2/auth?client_id=...&redirect_uri=...
```

---

### 1.4 Sign In with Google (URL Generation or ID Token)
- **Endpoint:** `POST /api/v1/auth/google`
- **Auth:** Public
- **Optional Fields:** `callbackURL`, `newUserCallbackURL`, `errorCallbackURL`, `disableRedirect` (default `true`), `idToken` (`{ token, nonce?, accessToken?, refreshToken?, expiresAt? }`), `scopes`, `requestSignUp`, `loginHint`

**Sample Request Body (Option A — Generate OAuth URL):**
```json
{
  "callbackURL": "http://localhost:5173/dashboard",
  "newUserCallbackURL": "http://localhost:5173/onboarding",
  "errorCallbackURL": "http://localhost:5173/login?error=google",
  "disableRedirect": true
}
```

**Sample Response (`200 OK` — Option A):**
```json
{
  "success": true,
  "message": "Google sign-in URL generated successfully.",
  "data": {
    "url": "https://accounts.google.com/o/oauth2/v2/auth?client_id=...&response_type=code&scope=email+profile",
    "redirect": true
  }
}
```

**Sample Request Body (Option B — Sign In with Google ID Token):**
```json
{
  "idToken": {
    "token": "eyJhbGciOiJSUzI1NiIsImtpZCI6IjEyMzQ1NiJ9...",
    "nonce": "random-nonce-value"
  }
}
```

**Sample Response (`200 OK` — Option B):**
```json
{
  "success": true,
  "message": "Signed in with Google successfully.",
  "data": {
    "redirect": false,
    "token": "z1A2bC3dE4fG5hI6jK7lM8nO9pQ0rS1tU2vW3xY4zA5",
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Arafat Rahman",
      "email": "arafat@dhakabadminton.com",
      "emailVerified": true,
      "image": "https://lh3.googleusercontent.com/a/example",
      "role": "OWNER",
      "isActive": "ACTIVE",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    }
  }
}
```

---

### 1.5 Logout
Invalidates the current session and clears session cookies.

- **Endpoint:** `POST /api/v1/auth/logout`
- **Auth:** `requireAuth`

**Sample Request Body:** *(none)*

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Logged out successfully.",
  "data": {
    "success": true
  }
}
```

---

### 1.6 Get Current Authenticated User & Session
- **Endpoint:** `GET /api/v1/auth/me`
- **Auth:** `requireAuth`

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Authenticated user retrieved successfully.",
  "data": {
    "user": {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Arafat Rahman",
      "email": "arafat@dhakabadminton.com",
      "emailVerified": false,
      "image": "https://cdn.example.com/avatars/arafat.png",
      "role": "OWNER",
      "isActive": "ACTIVE",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    },
    "session": {
      "id": "55555555-5555-4555-8555-555555555555",
      "userId": "11111111-1111-4111-8111-111111111111",
      "token": "x9K2mP7qR4sT8vW1yZ3bC5dF6gH0jL2nM4pQ6rS8tU0",
      "expiresAt": "2026-12-27T06:00:00.000Z",
      "ipAddress": "127.0.0.1",
      "userAgent": "Mozilla/5.0",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z"
    }
  }
}
```

---

## Module 2: Tenants (`/api/v1/tenants`)

Source: `src/modules/tenants/tenants.route.ts`

### 2.1 Create Tenant Workspace
Creates a new tenant workspace, assigns the authenticated user as `OWNER`, and initializes a default `booking_policy`.

- **Endpoint:** `POST /api/v1/tenants`
- **Auth:** `requireAuth`
- **Required Fields:** `name` (1–255 chars)
- **Optional Fields:** `slug` (2–100 lowercase alphanumeric + hyphens; derived from `name` if omitted), `description` (nullable, max 2000 chars), `timezone` (valid IANA timezone, default `"UTC"`)

**Sample Request Body:**
```json
{
  "name": "Gulshan Futsal Turf",
  "slug": "gulshan-futsal-turf",
  "description": "5-a-side floodlit rooftop turf with synthetic grass.",
  "timezone": "Asia/Dhaka"
}
```

**Sample Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Tenant created successfully.",
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "name": "Gulshan Futsal Turf",
    "description": "5-a-side floodlit rooftop turf with synthetic grass.",
    "slug": "gulshan-futsal-turf",
    "timezone": "Asia/Dhaka",
    "status": "ACTIVE",
    "createdAt": "2026-12-20T06:15:00.000Z",
    "updatedAt": "2026-12-20T06:15:00.000Z"
  }
}
```

---

### 2.2 Get Current Tenant Workspace
- **Endpoint:** `GET /api/v1/tenants/me`
- **Auth:** `requireAuth`, `requireTenant`
- **Optional Header:** `x-tenant-id: 22222222-2222-4222-8222-222222222222`

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Tenant retrieved successfully.",
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "name": "Dhaka Indoor Badminton Arena",
    "description": "Air-conditioned wooden-floor indoor badminton court in Banani.",
    "slug": "dhaka-badminton-arena",
    "timezone": "Asia/Dhaka",
    "status": "ACTIVE",
    "createdAt": "2026-12-20T06:00:00.000Z",
    "updatedAt": "2026-12-20T06:00:00.000Z"
  }
}
```

---

### 2.3 Update Current Tenant Workspace
Uses strict validation (`z.strictObject`); unknown keys are rejected. At least one valid field is required. Only `OWNER` may update `status`.

- **Endpoint:** `PATCH /api/v1/tenants/me`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Updatable Fields:** `name`, `slug`, `description` (nullable), `timezone`, `status` (`"ACTIVE" | "SUSPENDED" | "CANCELLED"` — `OWNER` only)

**Sample Request Body:**
```json
{
  "name": "Dhaka Pro Badminton Arena",
  "description": "Premium wooden-floor indoor badminton court with LED lighting and locker rooms.",
  "timezone": "Asia/Dhaka"
}
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Tenant updated successfully.",
  "data": {
    "id": "22222222-2222-4222-8222-222222222222",
    "name": "Dhaka Pro Badminton Arena",
    "description": "Premium wooden-floor indoor badminton court with LED lighting and locker rooms.",
    "slug": "dhaka-badminton-arena",
    "timezone": "Asia/Dhaka",
    "status": "ACTIVE",
    "createdAt": "2026-12-20T06:00:00.000Z",
    "updatedAt": "2026-12-20T06:30:00.000Z"
  }
}
```

---

## Module 3: Users (`/api/v1/users`)

Source: `src/modules/users/users.route.ts`
All routes require `requireAuth`, `requireTenant`, and `requireRole("OWNER", "ADMIN")`.

### 3.1 List Tenant Members
- **Endpoint:** `GET /api/v1/users`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Users retrieved successfully.",
  "data": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "name": "Arafat Rahman",
      "email": "arafat@dhakabadminton.com",
      "emailVerified": false,
      "image": "https://cdn.example.com/avatars/arafat.png",
      "isActive": "ACTIVE",
      "createdAt": "2026-12-20T06:00:00.000Z",
      "updatedAt": "2026-12-20T06:00:00.000Z",
      "membershipId": "33333333-3333-4333-8333-333333333333",
      "tenantId": "22222222-2222-4222-8222-222222222222",
      "role": "OWNER",
      "membershipStatus": "ACTIVE",
      "joinedAt": "2026-12-20T06:00:00.000Z"
    },
    {
      "id": "11111111-1111-4111-8111-222222222222",
      "name": "Nadia Karim",
      "email": "nadia@dhakabadminton.com",
      "emailVerified": true,
      "image": null,
      "isActive": "ACTIVE",
      "createdAt": "2026-12-20T07:00:00.000Z",
      "updatedAt": "2026-12-20T07:00:00.000Z",
      "membershipId": "33333333-3333-4333-8333-444444444444",
      "tenantId": "22222222-2222-4222-8222-222222222222",
      "role": "ADMIN",
      "membershipStatus": "ACTIVE",
      "joinedAt": "2026-12-20T07:00:00.000Z"
    }
  ]
}
```

---

### 3.2 Get Tenant Member by User ID
- **Endpoint:** `GET /api/v1/users/:id`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Path Params:** `id` — User UUID (e.g. `11111111-1111-4111-8111-222222222222`)

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "User retrieved successfully.",
  "data": {
    "id": "11111111-1111-4111-8111-222222222222",
    "name": "Nadia Karim",
    "email": "nadia@dhakabadminton.com",
    "emailVerified": true,
    "image": null,
    "isActive": "ACTIVE",
    "createdAt": "2026-12-20T07:00:00.000Z",
    "updatedAt": "2026-12-20T07:00:00.000Z",
    "membershipId": "33333333-3333-4333-8333-444444444444",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "role": "ADMIN",
    "membershipStatus": "ACTIVE",
    "joinedAt": "2026-12-20T07:00:00.000Z"
  }
}
```

---

### 3.3 Update Tenant Member Role
Only a tenant `OWNER` can assign or modify `OWNER`/`ADMIN` roles. A tenant must retain at least one active `OWNER`.

- **Endpoint:** `PATCH /api/v1/users/:id/role`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Path Params:** `id` — Target user UUID
- **Required Fields:** `role` (`"OWNER" | "ADMIN"`)

**Sample Request Body:**
```json
{
  "role": "OWNER"
}
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "User role updated successfully.",
  "data": {
    "id": "11111111-1111-4111-8111-222222222222",
    "name": "Nadia Karim",
    "email": "nadia@dhakabadminton.com",
    "emailVerified": true,
    "image": null,
    "isActive": "ACTIVE",
    "createdAt": "2026-12-20T07:00:00.000Z",
    "updatedAt": "2026-12-20T07:10:00.000Z",
    "membershipId": "33333333-3333-4333-8333-444444444444",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "role": "OWNER",
    "membershipStatus": "ACTIVE",
    "joinedAt": "2026-12-20T07:00:00.000Z"
  }
}
```

---

## Module 4: Booking Policies (`/api/v1/booking-policy`)

Source: `src/modules/booking-policies/booking-policies.route.ts`
All routes require `requireAuth`, `requireTenant`, and `requireRole("OWNER", "ADMIN")`.

### 4.1 Get Booking Policy
Returns the tenant's 1:1 booking policy (creates one with defaults if missing).

- **Endpoint:** `GET /api/v1/booking-policy`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking policy retrieved successfully.",
  "data": {
    "id": "44444444-4444-4444-8444-444444444444",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "slotDurationMinutes": 60,
    "minimumNoticeMinutes": 60,
    "advanceBookingDays": 30,
    "bufferMinutes": 0,
    "createdAt": "2026-12-20T06:00:00.000Z",
    "updatedAt": "2026-12-20T06:00:00.000Z"
  }
}
```

---

### 4.2 Update Booking Policy
Uses strict validation (`z.strictObject`). At least one field must be provided.

- **Endpoint:** `PATCH /api/v1/booking-policy`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Field Constraints:**
  - `slotDurationMinutes`: integer `5`–`1440` (default `60`)
  - `minimumNoticeMinutes`: integer `0`–`43200` (30 days; default `60`)
  - `advanceBookingDays`: integer `1`–`365` (default `30`)
  - `bufferMinutes`: integer `0`–`240` (default `0`)

**Sample Request Body:**
```json
{
  "slotDurationMinutes": 60,
  "minimumNoticeMinutes": 120,
  "advanceBookingDays": 14,
  "bufferMinutes": 15
}
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking policy updated successfully.",
  "data": {
    "id": "44444444-4444-4444-8444-444444444444",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "slotDurationMinutes": 60,
    "minimumNoticeMinutes": 120,
    "advanceBookingDays": 14,
    "bufferMinutes": 15,
    "createdAt": "2026-12-20T06:00:00.000Z",
    "updatedAt": "2026-12-20T06:45:00.000Z"
  }
}
```

---

## Module 5: Availabilities (`/api/v1/availability`)

Source: `src/modules/availabilities/availabilities.route.ts`
All routes require `requireAuth`, `requireTenant`, and `requireRole("OWNER", "ADMIN")`.

### 5.1 Get Weekly Availability
- **Endpoint:** `GET /api/v1/availability`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Notes:** `dayOfWeek` uses `0` = Sunday through `6` = Saturday. Times are in 24-hour `HH:MM` format interpreted in the tenant's `timezone`.

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Weekly availability retrieved successfully.",
  "data": {
    "timezone": "Asia/Dhaka",
    "intervals": [
      {
        "id": "66666666-6666-4666-8666-666666666601",
        "dayOfWeek": 1,
        "startTime": "09:00",
        "endTime": "12:00",
        "isActive": true
      },
      {
        "id": "66666666-6666-4666-8666-666666666602",
        "dayOfWeek": 1,
        "startTime": "14:00",
        "endTime": "22:00",
        "isActive": true
      },
      {
        "id": "66666666-6666-4666-8666-666666666603",
        "dayOfWeek": 2,
        "startTime": "09:00",
        "endTime": "22:00",
        "isActive": true
      }
    ]
  }
}
```

---

### 5.2 Replace Weekly Availability
Atomically replaces the tenant's entire weekly recurring schedule. Existing bookings are unaffected. Multiple non-overlapping half-open `[startTime, endTime)` intervals per weekday are allowed (up to 84 total intervals). `"00:00"` as `endTime` represents `24:00` (end of day).

- **Endpoint:** `PUT /api/v1/availability`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Field Constraints (`z.strictObject`):**
  - `intervals`: array (max 84 items) of:
    - `dayOfWeek`: integer `0`–`6` (`0` = Sunday ... `6` = Saturday)
    - `startTime`: `"HH:MM"` (`00:00`–`23:59`)
    - `endTime`: `"HH:MM"` (`00:01`–`24:00`, or `"00:00"` for midnight end-of-day); must be strictly greater than `startTime`
    - `isActive`: boolean (optional, defaults to `true`)

**Sample Request Body:**
```json
{
  "intervals": [
    {
      "dayOfWeek": 1,
      "startTime": "09:00",
      "endTime": "12:00",
      "isActive": true
    },
    {
      "dayOfWeek": 1,
      "startTime": "14:00",
      "endTime": "22:00",
      "isActive": true
    },
    {
      "dayOfWeek": 2,
      "startTime": "09:00",
      "endTime": "22:00",
      "isActive": true
    },
    {
      "dayOfWeek": 5,
      "startTime": "15:00",
      "endTime": "24:00",
      "isActive": true
    }
  ]
}
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Weekly availability updated successfully.",
  "data": {
    "timezone": "Asia/Dhaka",
    "intervals": [
      {
        "id": "66666666-6666-4666-8666-666666666601",
        "dayOfWeek": 1,
        "startTime": "09:00",
        "endTime": "12:00",
        "isActive": true
      },
      {
        "id": "66666666-6666-4666-8666-666666666602",
        "dayOfWeek": 1,
        "startTime": "14:00",
        "endTime": "22:00",
        "isActive": true
      },
      {
        "id": "66666666-6666-4666-8666-666666666603",
        "dayOfWeek": 2,
        "startTime": "09:00",
        "endTime": "22:00",
        "isActive": true
      },
      {
        "id": "66666666-6666-4666-8666-666666666604",
        "dayOfWeek": 5,
        "startTime": "15:00",
        "endTime": "24:00",
        "isActive": true
      }
    ]
  }
}
```

---

## Module 6: Availability Blocks (`/api/v1/availability-blocks`)

Source: `src/modules/availability-blocks/availability-blocks.route.ts`
All routes require `requireAuth`, `requireTenant`, and `requireRole("OWNER", "ADMIN")`.

### 6.1 List Availability Blocks
Lists blocks overlapping `[from, to)`. Defaults to blocks that have not yet ended (`from = now`, `to = from + 400 days`). Maximum query span is 400 days.

- **Endpoint:** `GET /api/v1/availability-blocks`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Optional Query Params:**
  - `from`: ISO 8601 date-time with offset (e.g. `2026-12-20T00:00:00Z`)
  - `to`: ISO 8601 date-time with offset (e.g. `2026-12-31T23:59:59Z`)

**Sample Request:**
```http
GET /api/v1/availability-blocks?from=2026-12-20T00:00:00Z&to=2026-12-31T23:59:59Z
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Availability blocks retrieved successfully.",
  "data": [
    {
      "id": "77777777-7777-4777-8777-777777777777",
      "tenantId": "22222222-2222-4222-8222-222222222222",
      "startAt": "2026-12-25T00:00:00.000Z",
      "endAt": "2026-12-25T18:00:00.000Z",
      "reason": "Annual court floor polishing & maintenance",
      "createdAt": "2026-12-20T07:30:00.000Z"
    }
  ]
}
```

---

### 6.2 Create Availability Block
Blocks a time range `[startAt, endAt)` from public booking. Rejects with `409 Conflict` if the period overlaps any existing active (non-cancelled) booking.

- **Endpoint:** `POST /api/v1/availability-blocks`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Field Constraints (`z.strictObject`):**
  - `startAt`: ISO 8601 date-time with timezone offset; must be `< endAt`
  - `endAt`: ISO 8601 date-time with timezone offset; must be in the future; max duration 366 days
  - `reason`: optional string (nullable, max 500 chars)

**Sample Request Body:**
```json
{
  "startAt": "2026-12-25T00:00:00Z",
  "endAt": "2026-12-25T18:00:00Z",
  "reason": "Annual court floor polishing & maintenance"
}
```

**Sample Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Availability block created successfully.",
  "data": {
    "id": "77777777-7777-4777-8777-777777777777",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "startAt": "2026-12-25T00:00:00.000Z",
    "endAt": "2026-12-25T18:00:00.000Z",
    "reason": "Annual court floor polishing & maintenance",
    "createdAt": "2026-12-20T07:30:00.000Z"
  }
}
```

**Sample Conflict Response (`409 Conflict` — when overlapping active bookings exist):**
```json
{
  "success": false,
  "message": "This period overlaps existing bookings. Cancel or reschedule them before blocking the time.",
  "errors": {
    "conflictingBookings": [
      {
        "id": "88888888-8888-4888-8888-888888888888",
        "startAt": "2026-12-25T04:00:00.000Z",
        "endAt": "2026-12-25T05:00:00.000Z",
        "customerName": "Rahim Uddin"
      }
    ]
  }
}
```

---

### 6.3 Delete Availability Block
- **Endpoint:** `DELETE /api/v1/availability-blocks/:id`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Path Params:** `id` — Block UUID (e.g. `77777777-7777-4777-8777-777777777777`)

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Availability block removed successfully.",
  "data": {
    "id": "77777777-7777-4777-8777-777777777777",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "startAt": "2026-12-25T00:00:00.000Z",
    "endAt": "2026-12-25T18:00:00.000Z",
    "reason": "Annual court floor polishing & maintenance",
    "createdAt": "2026-12-20T07:30:00.000Z"
  }
}
```

---

## Module 7: Bookings (`/api/v1/bookings`)

Source: `src/modules/bookings/bookings.route.ts`
All routes require `requireAuth`, `requireTenant`, and `requireRole("OWNER", "ADMIN")`.

### 7.1 List Tenant Bookings
Returns chronologically ordered bookings with pagination.

- **Endpoint:** `GET /api/v1/bookings`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Optional Query Params:**
  - `date`: Local calendar date `YYYY-MM-DD` in tenant timezone (cannot be combined with `from`/`to`)
  - `from`: ISO 8601 date-time with offset
  - `to`: ISO 8601 date-time with offset (max span 400 days from `from`)
  - `status`: `"CONFIRMED" | "CANCELLED" | "COMPLETED"`
  - `page`: integer `>= 1` (default `1`)
  - `limit`: integer `1`–`100` (default `20`)

**Sample Request:**
```http
GET /api/v1/bookings?date=2026-12-21&status=CONFIRMED&page=1&limit=20
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Bookings retrieved successfully.",
  "data": {
    "bookings": [
      {
        "id": "88888888-8888-4888-8888-888888888888",
        "tenantId": "22222222-2222-4222-8222-222222222222",
        "reference": "k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI",
        "customerName": "Rahim Uddin",
        "customerEmail": "rahim@example.com",
        "customerPhone": "+8801711223344",
        "startAt": "2026-12-21T04:00:00.000Z",
        "endAt": "2026-12-21T05:00:00.000Z",
        "status": "CONFIRMED",
        "createdAt": "2026-12-20T08:00:00.000Z",
        "updatedAt": "2026-12-20T08:00:00.000Z"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1,
      "totalPages": 1
    }
  }
}
```

---

### 7.2 Get Booking by ID
- **Endpoint:** `GET /api/v1/bookings/:id`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Path Params:** `id` — Booking UUID (e.g. `88888888-8888-4888-8888-888888888888`)

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking retrieved successfully.",
  "data": {
    "id": "88888888-8888-4888-8888-888888888888",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "reference": "k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI",
    "customerName": "Rahim Uddin",
    "customerEmail": "rahim@example.com",
    "customerPhone": "+8801711223344",
    "startAt": "2026-12-21T04:00:00.000Z",
    "endAt": "2026-12-21T05:00:00.000Z",
    "status": "CONFIRMED",
    "createdAt": "2026-12-20T08:00:00.000Z",
    "updatedAt": "2026-12-20T08:00:00.000Z"
  }
}
```

---

### 7.3 Reschedule Booking
Moves a `CONFIRMED` booking to a new valid slot start time. `endAt` is computed automatically from the tenant's current `BookingPolicy`. Owners/admins may bypass customer `minimumNoticeMinutes` and `advanceBookingDays` limits, but the slot must still align with weekly working hours and not conflict with other active bookings (including `bufferMinutes`) or availability blocks.

- **Endpoint:** `PATCH /api/v1/bookings/:id/reschedule`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Path Params:** `id` — Booking UUID
- **Required Fields (`z.strictObject`):** `startAt` (ISO 8601 date-time with offset, in the future)

**Sample Request Body:**
```json
{
  "startAt": "2026-12-21T08:00:00.000Z"
}
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking rescheduled successfully.",
  "data": {
    "id": "88888888-8888-4888-8888-888888888888",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "reference": "k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI",
    "customerName": "Rahim Uddin",
    "customerEmail": "rahim@example.com",
    "customerPhone": "+8801711223344",
    "startAt": "2026-12-21T08:00:00.000Z",
    "endAt": "2026-12-21T09:00:00.000Z",
    "status": "CONFIRMED",
    "createdAt": "2026-12-20T08:00:00.000Z",
    "updatedAt": "2026-12-20T08:15:00.000Z"
  }
}
```

---

### 7.4 Cancel Booking
Transitions a `CONFIRMED` booking to `CANCELLED`, immediately freeing its slot.

- **Endpoint:** `PATCH /api/v1/bookings/:id/cancel`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Path Params:** `id` — Booking UUID

**Sample Request Body:** *(none)*

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking cancelled successfully.",
  "data": {
    "id": "88888888-8888-4888-8888-888888888888",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "reference": "k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI",
    "customerName": "Rahim Uddin",
    "customerEmail": "rahim@example.com",
    "customerPhone": "+8801711223344",
    "startAt": "2026-12-21T08:00:00.000Z",
    "endAt": "2026-12-21T09:00:00.000Z",
    "status": "CANCELLED",
    "createdAt": "2026-12-20T08:00:00.000Z",
    "updatedAt": "2026-12-20T08:20:00.000Z"
  }
}
```

---

### 7.5 Complete Booking
Transitions a `CONFIRMED` booking to `COMPLETED`.

- **Endpoint:** `PATCH /api/v1/bookings/:id/complete`
- **Auth:** `requireAuth`, `requireTenant`, `requireRole("OWNER", "ADMIN")`
- **Path Params:** `id` — Booking UUID

**Sample Request Body:** *(none)*

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking marked as completed.",
  "data": {
    "id": "88888888-8888-4888-8888-888888888888",
    "tenantId": "22222222-2222-4222-8222-222222222222",
    "reference": "k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI",
    "customerName": "Rahim Uddin",
    "customerEmail": "rahim@example.com",
    "customerPhone": "+8801711223344",
    "startAt": "2026-12-21T08:00:00.000Z",
    "endAt": "2026-12-21T09:00:00.000Z",
    "status": "COMPLETED",
    "createdAt": "2026-12-20T08:00:00.000Z",
    "updatedAt": "2026-12-21T09:05:00.000Z"
  }
}
```

---

## Module 8: Public Bookings (`/api/v1/public`)

Source: `src/modules/public-bookings/public-bookings.route.ts`
Unauthenticated endpoints powering a business's public booking page (`oncordo.com/s/:slug`). Only `ACTIVE` tenants are visible; inactive or unknown slugs return `404`.

### 8.1 Get Public Business Profile
- **Endpoint:** `GET /api/v1/public/:slug`
- **Auth:** Public
- **Path Params:** `slug` — Public tenant slug (e.g. `dhaka-badminton-arena`)

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Business retrieved successfully.",
  "data": {
    "name": "Dhaka Indoor Badminton Arena",
    "slug": "dhaka-badminton-arena",
    "description": "Air-conditioned wooden-floor indoor badminton court in Banani.",
    "timezone": "Asia/Dhaka",
    "bookingPolicy": {
      "slotDurationMinutes": 60,
      "minimumNoticeMinutes": 60,
      "advanceBookingDays": 30
    },
    "weeklyHours": [
      {
        "dayOfWeek": 1,
        "startTime": "09:00",
        "endTime": "12:00"
      },
      {
        "dayOfWeek": 1,
        "startTime": "14:00",
        "endTime": "22:00"
      },
      {
        "dayOfWeek": 2,
        "startTime": "09:00",
        "endTime": "22:00"
      }
    ]
  }
}
```

---

### 8.2 Get Available Slots for a Date
Dynamically computes bookable slots for a local date from `BusinessAvailability`, `BookingPolicy` (`slotDurationMinutes`, `minimumNoticeMinutes`, `advanceBookingDays`, `bufferMinutes`), `AvailabilityBlock`, and active `Booking` rows.

- **Endpoint:** `GET /api/v1/public/:slug/availability`
- **Auth:** Public
- **Path Params:** `slug` — Public tenant slug
- **Required Query Params:** `date` — Valid calendar date in `YYYY-MM-DD` format (interpreted in the business's `timezone`)

**Sample Request:**
```http
GET /api/v1/public/dhaka-badminton-arena/availability?date=2026-12-21
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Available slots retrieved successfully.",
  "data": {
    "date": "2026-12-21",
    "timezone": "Asia/Dhaka",
    "slotDurationMinutes": 60,
    "slots": [
      {
        "startAt": "2026-12-21T03:00:00.000Z",
        "endAt": "2026-12-21T04:00:00.000Z",
        "localStartTime": "09:00",
        "localEndTime": "10:00"
      },
      {
        "startAt": "2026-12-21T04:00:00.000Z",
        "endAt": "2026-12-21T05:00:00.000Z",
        "localStartTime": "10:00",
        "localEndTime": "11:00"
      },
      {
        "startAt": "2026-12-21T05:00:00.000Z",
        "endAt": "2026-12-21T06:00:00.000Z",
        "localStartTime": "11:00",
        "localEndTime": "12:00"
      },
      {
        "startAt": "2026-12-21T08:00:00.000Z",
        "endAt": "2026-12-21T09:00:00.000Z",
        "localStartTime": "14:00",
        "localEndTime": "15:00"
      }
    ]
  }
}
```

---

### 8.3 Create Public Booking
Books a single available slot. Uses strict validation (`z.strictObject`): clients **only** submit `startAt` (submitting `endAt` is rejected with `400`); the server computes `endAt` from `BookingPolicy`. Concurrency-safe via tenant row lock + PostgreSQL exclusion constraint.

- **Endpoint:** `POST /api/v1/public/:slug/bookings`
- **Auth:** Public
- **Path Params:** `slug` — Public tenant slug
- **Field Constraints (`z.strictObject`):**
  - `customerName`: string, 1–255 chars (required)
  - `customerEmail`: valid email, max 255 chars (required)
  - `customerPhone`: optional/nullable string matching `/^\+?[0-9 ()-]{6,30}$/`
  - `startAt`: ISO 8601 date-time with offset matching an available slot (required)

**Sample Request Body:**
```json
{
  "customerName": "Rahim Uddin",
  "customerEmail": "rahim@example.com",
  "customerPhone": "+8801711223344",
  "startAt": "2026-12-21T04:00:00.000Z"
}
```

**Sample Response (`201 Created`):**
```json
{
  "success": true,
  "message": "Booking confirmed.",
  "data": {
    "reference": "k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI",
    "status": "CONFIRMED",
    "customerName": "Rahim Uddin",
    "customerEmail": "rahim@example.com",
    "customerPhone": "+8801711223344",
    "startAt": "2026-12-21T04:00:00.000Z",
    "endAt": "2026-12-21T05:00:00.000Z",
    "business": {
      "name": "Dhaka Indoor Badminton Arena",
      "slug": "dhaka-badminton-arena",
      "timezone": "Asia/Dhaka"
    }
  }
}
```

---

### 8.4 Get Booking by Public Reference
- **Endpoint:** `GET /api/v1/public/:slug/bookings/:reference`
- **Auth:** Public
- **Path Params:**
  - `slug` — Public tenant slug
  - `reference` — Unguessable booking reference returned on confirmation (max 64 chars)

**Sample Request:**
```http
GET /api/v1/public/dhaka-badminton-arena/bookings/k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI
```

**Sample Response (`200 OK`):**
```json
{
  "success": true,
  "message": "Booking retrieved successfully.",
  "data": {
    "reference": "k7Lm9NpQ2rSt4UvW6xYz8AbC0dEf1GhI",
    "status": "CONFIRMED",
    "customerName": "Rahim Uddin",
    "customerEmail": "rahim@example.com",
    "customerPhone": "+8801711223344",
    "startAt": "2026-12-21T04:00:00.000Z",
    "endAt": "2026-12-21T05:00:00.000Z",
    "business": {
      "name": "Dhaka Indoor Badminton Arena",
      "slug": "dhaka-badminton-arena",
      "timezone": "Asia/Dhaka"
    }
  }
}
```
