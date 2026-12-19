import crypto from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { inArray } from "drizzle-orm";
import app from "../app.js";
import { closeDatabase, db } from "../db/index.js";
import { tenants, users } from "../db/schema/index.js";

/**
 * End-to-end integration, concurrency, and multi-tenant isolation test suite.
 *
 * Requires a migrated PostgreSQL database (including the custom GiST exclusion
 * constraints migration). Run with:
 *   RUN_DB_TESTS=true bun test src/tests/booking-workflow.integration.test.ts
 */
const runDbTests = process.env.RUN_DB_TESTS === "true";

const formatDate = (date: Date): string => date.toISOString().slice(0, 10);

const getFutureLocalDate = (daysAhead: number): { dateStr: string; dayOfWeek: number } => {
	const target = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
	const dateStr = formatDate(target);
	const dayOfWeek = new Date(`${dateStr}T00:00:00Z`).getUTCDay();
	return { dateStr, dayOfWeek };
};

describe.skipIf(!runDbTests)("Booking workflow, concurrency & tenant isolation (DB)", () => {
	let server: Server;
	let baseUrl: string;

	const runId = crypto.randomBytes(4).toString("hex");
	const createdTenantIds: string[] = [];
	const createdUserIds: string[] = [];

	let cookieA = "";
	let tenantAId = "";
	let slugA = "";

	let cookieB = "";
	let tenantBId = "";
	let slugB = "";

	let bookingId = "";
	let bookingReference = "";
	let bookedSlotStartAt = "";
	let secondSlotStartAt = "";
	let blockAId = "";

	const { dateStr: targetDate, dayOfWeek: targetDow } = getFutureLocalDate(5);

	const jsonRequest = async <T = unknown>(
		path: string,
		options: {
			method?: string;
			cookie?: string;
			headers?: Record<string, string>;
			body?: unknown;
		} = {},
	) => {
		const headers: Record<string, string> = { ...options.headers };
		if (options.cookie) headers.cookie = options.cookie;
		if (options.body !== undefined) headers["content-type"] = "application/json";

		const res = await fetch(`${baseUrl}${path}`, {
			method: options.method ?? "GET",
			headers,
			body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
		});

		const json = (await res.json()) as { success: boolean; message: string; data: T; errors?: unknown };
		return { res, json };
	};

	beforeAll(async () => {
		await new Promise<void>((resolve) => {
			server = app.listen(0, "127.0.0.1", () => resolve());
		});
		const { port } = server.address() as AddressInfo;
		baseUrl = `http://127.0.0.1:${port}`;
	});

	afterAll(async () => {
		if (createdTenantIds.length > 0) {
			await db.delete(tenants).where(inArray(tenants.id, createdTenantIds));
		}
		if (createdUserIds.length > 0) {
			await db.delete(users).where(inArray(users.id, createdUserIds));
		}
		await closeDatabase();
		await new Promise<void>((resolve, reject) => {
			server.close((err) => (err ? reject(err) : resolve()));
		});
	});

	test("registers two isolated business tenants with owners", async () => {
		const regA = await jsonRequest<{
			user: { id: string };
			tenant: { id: string; slug: string; timezone: string };
		}>("/api/v1/auth/register-tenant", {
			method: "POST",
			body: {
				name: "Owner A",
				email: `owner-a-${runId}@example.com`,
				password: "Password123!",
				tenantName: `Sunrise Club ${runId}`,
				tenantDescription: "Indoor badminton courts",
				timezone: "Asia/Dhaka",
			},
		});

		expect(regA.res.status).toBe(201);
		cookieA = regA.res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
		tenantAId = regA.json.data.tenant.id;
		slugA = regA.json.data.tenant.slug;
		createdTenantIds.push(tenantAId);
		createdUserIds.push(regA.json.data.user.id);

		const regB = await jsonRequest<{
			user: { id: string };
			tenant: { id: string; slug: string };
		}>("/api/v1/auth/register-tenant", {
			method: "POST",
			body: {
				name: "Owner B",
				email: `owner-b-${runId}@example.com`,
				password: "Password123!",
				tenantName: `Ace Training ${runId}`,
				timezone: "UTC",
			},
		});

		expect(regB.res.status).toBe(201);
		cookieB = regB.res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
		tenantBId = regB.json.data.tenant.id;
		slugB = regB.json.data.tenant.slug;
		createdTenantIds.push(tenantBId);
		createdUserIds.push(regB.json.data.user.id);
	});

	test("configures booking policy and weekly availability (rejecting overlaps)", async () => {
		const policyRes = await jsonRequest<{ slotDurationMinutes: number }>("/api/v1/booking-policy", {
			method: "PATCH",
			cookie: cookieA,
			body: {
				slotDurationMinutes: 60,
				minimumNoticeMinutes: 60,
				advanceBookingDays: 30,
				bufferMinutes: 0,
			},
		});
		expect(policyRes.res.status).toBe(200);
		expect(policyRes.json.data.slotDurationMinutes).toBe(60);

		const overlapRes = await jsonRequest("/api/v1/availability", {
			method: "PUT",
			cookie: cookieA,
			body: {
				intervals: [
					{ dayOfWeek: targetDow, startTime: "08:00", endTime: "12:00" },
					{ dayOfWeek: targetDow, startTime: "11:00", endTime: "15:00" },
				],
			},
		});
		expect(overlapRes.res.status).toBe(400);

		const availRes = await jsonRequest("/api/v1/availability", {
			method: "PUT",
			cookie: cookieA,
			body: {
				intervals: [
					{ dayOfWeek: targetDow, startTime: "09:00", endTime: "12:00" },
					{ dayOfWeek: targetDow, startTime: "14:00", endTime: "16:00" },
				],
			},
		});
		expect(availRes.res.status).toBe(200);
	});

	test("prevents double-bookings under concurrent requests for the same slot", async () => {
		const slotsRes = await jsonRequest<{
			slots: Array<{ startAt: string; endAt: string; localStartTime: string }>;
		}>(`/api/v1/public/${slugA}/availability?date=${targetDate}`);

		expect(slotsRes.res.status).toBe(200);
		expect(slotsRes.json.data.slots.length).toBeGreaterThanOrEqual(3);

		bookedSlotStartAt = slotsRes.json.data.slots[0]!.startAt;
		secondSlotStartAt = slotsRes.json.data.slots[1]!.startAt;

		const results = await Promise.all(
			Array.from({ length: 5 }, (_, index) =>
				jsonRequest<{ reference: string; startAt: string; endAt: string }>(
					`/api/v1/public/${slugA}/bookings`,
					{
						method: "POST",
						body: {
							customerName: `Customer ${index + 1}`,
							customerEmail: `customer${index + 1}-${runId}@example.com`,
							startAt: bookedSlotStartAt,
						},
					},
				),
			),
		);

		const created = results.filter((item) => item.res.status === 201);
		const conflicts = results.filter((item) => item.res.status === 409);

		expect(created).toHaveLength(1);
		expect(conflicts).toHaveLength(4);

		bookingReference = created[0]!.json.data.reference;

		const lookupRes = await jsonRequest<{ reference: string }>(
			`/api/v1/public/${slugA}/bookings/${bookingReference}`,
		);
		expect(lookupRes.res.status).toBe(200);
		expect(lookupRes.json.data.reference).toBe(bookingReference);

		// Reference must not be readable through another tenant's public slug
		const wrongTenantLookup = await jsonRequest(
			`/api/v1/public/${slugB}/bookings/${bookingReference}`,
		);
		expect(wrongTenantLookup.res.status).toBe(404);
	});

	test("rejects availability block overlapping an active booking", async () => {
		const blockEnd = new Date(new Date(bookedSlotStartAt).getTime() + 60 * 60 * 1000).toISOString();
		const conflictBlock = await jsonRequest("/api/v1/availability-blocks", {
			method: "POST",
			cookie: cookieA,
			body: {
				startAt: bookedSlotStartAt,
				endAt: blockEnd,
				reason: "Maintenance",
			},
		});

		expect(conflictBlock.res.status).toBe(409);
	});

	test("owner lists, reschedules, blocks freed slot, and cancels booking", async () => {
		const listRes = await jsonRequest<{ bookings: Array<{ id: string }> }>(
			`/api/v1/bookings?date=${targetDate}`,
			{ cookie: cookieA },
		);
		expect(listRes.res.status).toBe(200);
		expect(listRes.json.data.bookings).toHaveLength(1);
		bookingId = listRes.json.data.bookings[0]!.id;

		// Reschedule to second slot
		const rescheduleRes = await jsonRequest<{ startAt: string }>(
			`/api/v1/bookings/${bookingId}/reschedule`,
			{
				method: "PATCH",
				cookie: cookieA,
				body: { startAt: secondSlotStartAt },
			},
		);
		expect(rescheduleRes.res.status).toBe(200);
		expect(rescheduleRes.json.data.startAt).toBe(secondSlotStartAt);

		// Blocking the freed first slot now succeeds
		const blockEnd = new Date(new Date(bookedSlotStartAt).getTime() + 60 * 60 * 1000).toISOString();
		const blockRes = await jsonRequest<{ id: string }>("/api/v1/availability-blocks", {
			method: "POST",
			cookie: cookieA,
			body: {
				startAt: bookedSlotStartAt,
				endAt: blockEnd,
				reason: "Court resurfacing",
			},
		});
		expect(blockRes.res.status).toBe(201);
		blockAId = blockRes.json.data.id;
	});

	test("enforces strict multi-tenant isolation between Tenant A and Tenant B", async () => {
		// Tenant B cannot impersonate Tenant A via x-tenant-id header
		const spoofHeader = await jsonRequest("/api/v1/bookings", {
			cookie: cookieB,
			headers: { "x-tenant-id": tenantAId },
		});
		expect(spoofHeader.res.status).toBe(403);

		// Tenant B sees zero bookings in its own workspace
		const listB = await jsonRequest<{ bookings: unknown[] }>("/api/v1/bookings", {
			cookie: cookieB,
		});
		expect(listB.res.status).toBe(200);
		expect(listB.json.data.bookings).toHaveLength(0);

		// Tenant B cannot read, reschedule, cancel, or delete Tenant A's records
		const readA = await jsonRequest(`/api/v1/bookings/${bookingId}`, { cookie: cookieB });
		expect(readA.res.status).toBe(404);

		const rescheduleA = await jsonRequest(`/api/v1/bookings/${bookingId}/reschedule`, {
			method: "PATCH",
			cookie: cookieB,
			body: { startAt: secondSlotStartAt },
		});
		expect(rescheduleA.res.status).toBe(404);

		const cancelA = await jsonRequest(`/api/v1/bookings/${bookingId}/cancel`, {
			method: "PATCH",
			cookie: cookieB,
		});
		expect(cancelA.res.status).toBe(404);

		const deleteBlockA = await jsonRequest(`/api/v1/availability-blocks/${blockAId}`, {
			method: "DELETE",
			cookie: cookieB,
		});
		expect(deleteBlockA.res.status).toBe(404);

		// Owner A cancels its booking and cannot cancel twice
		const cancelOk = await jsonRequest<{ status: string }>(
			`/api/v1/bookings/${bookingId}/cancel`,
			{ method: "PATCH", cookie: cookieA },
		);
		expect(cancelOk.res.status).toBe(200);
		expect(cancelOk.json.data.status).toBe("CANCELLED");

		const cancelAgain = await jsonRequest(`/api/v1/bookings/${bookingId}/cancel`, {
			method: "PATCH",
			cookie: cookieA,
		});
		expect(cancelAgain.res.status).toBe(409);
	});
});
