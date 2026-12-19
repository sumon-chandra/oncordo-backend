import { describe, expect, test } from "bun:test";
import { detectSlotConflict } from "./bookings.service.js";

const utc = (iso: string) => new Date(iso);

describe("detectSlotConflict", () => {
	const slot = {
		startAt: utc("2026-12-21T04:00:00Z"),
		endAt: utc("2026-12-21T05:00:00Z"),
	};

	test("returns null when no bookings or blocks overlap (including adjacent half-open ranges)", () => {
		const result = detectSlotConflict(slot, {
			bufferMinutes: 0,
			bookings: [
				{ startAt: utc("2026-12-21T03:00:00Z"), endAt: utc("2026-12-21T04:00:00Z") },
				{ startAt: utc("2026-12-21T05:00:00Z"), endAt: utc("2026-12-21T06:00:00Z") },
			],
			blocks: [
				{ startAt: utc("2026-12-21T05:00:00Z"), endAt: utc("2026-12-21T07:00:00Z") },
			],
		});

		expect(result).toBeNull();
	});

	test("detects overlapping active bookings", () => {
		const result = detectSlotConflict(slot, {
			bufferMinutes: 0,
			bookings: [
				{ startAt: utc("2026-12-21T04:30:00Z"), endAt: utc("2026-12-21T05:30:00Z") },
			],
			blocks: [],
		});

		expect(result).toBe("BOOKING");
	});

	test("enforces bufferMinutes around existing bookings", () => {
		const result = detectSlotConflict(slot, {
			bufferMinutes: 15,
			bookings: [
				{ startAt: utc("2026-12-21T05:00:00Z"), endAt: utc("2026-12-21T06:00:00Z") },
			],
			blocks: [],
		});

		expect(result).toBe("BOOKING");
	});

	test("detects overlapping availability blocks", () => {
		const result = detectSlotConflict(slot, {
			bufferMinutes: 0,
			bookings: [],
			blocks: [
				{ startAt: utc("2026-12-21T03:30:00Z"), endAt: utc("2026-12-21T04:15:00Z") },
			],
		});

		expect(result).toBe("BLOCK");
	});
});
