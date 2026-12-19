import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import app from "../app.js";

let server: Server;
let baseUrl: string;

beforeAll(async () => {
	await new Promise<void>((resolve) => {
		server = app.listen(0, "127.0.0.1", () => resolve());
	});
	const { port } = server.address() as AddressInfo;
	baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
	await new Promise<void>((resolve, reject) => {
		server.close((err) => (err ? reject(err) : resolve()));
	});
});

describe("HTTP app & middleware layer", () => {
	test("GET / responds with 200 JSON and attaches x-request-id", async () => {
		const res = await fetch(`${baseUrl}/`);
		const body = (await res.json()) as { success: boolean; message: string };

		expect(res.status).toBe(200);
		expect(body.success).toBe(true);
		expect(res.headers.get("x-request-id")).toBeTruthy();
	});

	test("forwards valid x-request-id and replaces invalid values", async () => {
		const validRes = await fetch(`${baseUrl}/`, {
			headers: { "x-request-id": "req-abc_123.45" },
		});
		expect(validRes.headers.get("x-request-id")).toBe("req-abc_123.45");

		const invalidRes = await fetch(`${baseUrl}/`, {
			headers: { "x-request-id": "bad id with spaces!" },
		});
		expect(invalidRes.headers.get("x-request-id")).not.toBe("bad id with spaces!");
		expect(invalidRes.headers.get("x-request-id")).toBeTruthy();
	});

	test("returns JSON 404 for unknown routes", async () => {
		const res = await fetch(`${baseUrl}/api/v1/does-not-exist`);
		const body = (await res.json()) as { success: boolean; errors: string };

		expect(res.status).toBe(404);
		expect(body.success).toBe(false);
		expect(body.errors).toBe("NOT_FOUND");
	});

	test("returns 400 JSON for malformed JSON payloads", async () => {
		const res = await fetch(`${baseUrl}/api/v1/public/demo/bookings`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: "{ invalid json",
		});
		const body = (await res.json()) as { success: boolean; message: string };

		expect(res.status).toBe(400);
		expect(body.success).toBe(false);
		expect(body.message).toBe("Invalid JSON payload.");
	});

	test("rejects client-supplied endAt on public booking creation", async () => {
		const res = await fetch(`${baseUrl}/api/v1/public/demo/bookings`, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				customerName: "Rahim",
				customerEmail: "rahim@example.com",
				startAt: "2026-12-21T04:00:00.000Z",
				endAt: "2026-12-21T06:00:00.000Z",
			}),
		});
		const body = (await res.json()) as { success: boolean };

		expect(res.status).toBe(400);
		expect(body.success).toBe(false);
	});

	test("rejects invalid calendar dates on public availability lookup", async () => {
		const res = await fetch(`${baseUrl}/api/v1/public/demo/availability?date=2026-02-30`);
		const body = (await res.json()) as { success: boolean };

		expect(res.status).toBe(400);
		expect(body.success).toBe(false);
	});

	test("protects all owner endpoints with 401 when unauthenticated", async () => {
		const endpoints = [
			"/api/v1/tenants/me",
			"/api/v1/booking-policy",
			"/api/v1/availability",
			"/api/v1/availability-blocks",
			"/api/v1/bookings",
		];

		for (const endpoint of endpoints) {
			const res = await fetch(`${baseUrl}${endpoint}`);
			expect(res.status).toBe(401);
		}
	});
});
