import { describe, expect, test } from "bun:test";
import { getLocalDate, zonedTimeToUtc } from "../../utilities/time-zone.js";
import { filterAvailableSlots, generateCandidateSlots } from "./public-bookings.slots.js";

const date = { year: 2026, month: 12, day: 21 }; // Monday
const tz = "Asia/Dhaka"; // UTC+6, no DST

const policy = {
	slotDurationMinutes: 60,
	bufferMinutes: 0,
	minimumNoticeMinutes: 60,
	advanceBookingDays: 30,
};

describe("time-zone helpers", () => {
	test("converts tenant wall-clock time to UTC", () => {
		expect(zonedTimeToUtc(date, 10 * 60, tz).toISOString()).toBe("2026-12-21T04:00:00.000Z");
		// 24:00 is midnight at the end of the local day
		expect(zonedTimeToUtc(date, 1440, tz).toISOString()).toBe("2026-12-21T18:00:00.000Z");
	});

	test("handles DST zones", () => {
		// New York switched to EDT (UTC-4) on 2026-03-08
		expect(zonedTimeToUtc({ year: 2026, month: 3, day: 9 }, 9 * 60, "America/New_York").toISOString()).toBe(
			"2026-03-09T13:00:00.000Z",
		);
		expect(zonedTimeToUtc({ year: 2026, month: 3, day: 6 }, 9 * 60, "America/New_York").toISOString()).toBe(
			"2026-03-06T14:00:00.000Z",
		);
	});

	test("derives the local date of an instant", () => {
		expect(getLocalDate(new Date("2026-12-20T19:30:00Z"), tz)).toEqual(date);
	});
});

describe("slot engine", () => {
	const intervals = [{ startMinutes: 7 * 60, endMinutes: 1440 }];

	test("generates fixed-duration slots across working hours", () => {
		const slots = generateCandidateSlots(date, intervals, policy, tz);
		expect(slots).toHaveLength(17);
		expect(slots[0]!.localStartTime).toBe("07:00");
		expect(slots.at(-1)!.localEndTime).toBe("24:00");
	});

	test("supports split hours and buffers", () => {
		const slots = generateCandidateSlots(
			date,
			[
				{ startMinutes: 7 * 60, endMinutes: 12 * 60 },
				{ startMinutes: 14 * 60, endMinutes: 16 * 60 },
			],
			{ slotDurationMinutes: 60, bufferMinutes: 30 },
			tz,
		);
		expect(slots.map((slot) => slot.localStartTime)).toEqual(["07:00", "08:30", "10:00", "14:00"]);
	});

	test("excludes past, notice, booked and blocked slots (half-open ranges)", () => {
		const candidates = generateCandidateSlots(date, intervals, policy, tz);
		const now = new Date("2026-12-21T01:30:00Z"); // 07:30 local
		const available = filterAvailableSlots(candidates, {
			now,
			policy,
			bookings: [{ startAt: new Date("2026-12-21T02:00:00Z"), endAt: new Date("2026-12-21T03:00:00Z") }], // 08-09
			blocks: [{ startAt: new Date("2026-12-21T04:00:00Z"), endAt: new Date("2026-12-21T05:00:00Z") }], // 10-11
		});
		const starts = available.map((slot) => slot.localStartTime);
		expect(starts.slice(0, 3)).toEqual(["09:00", "11:00", "12:00"]);
		expect(starts).not.toContain("07:00"); // past
		expect(starts).not.toContain("08:00"); // booked + inside notice window
		expect(starts).not.toContain("10:00"); // blocked
	});

	test("buffer keeps a gap around existing bookings", () => {
		const bufferPolicy = { ...policy, bufferMinutes: 30, minimumNoticeMinutes: 0 };
		const candidates = generateCandidateSlots(date, [{ startMinutes: 8 * 60, endMinutes: 12 * 60 }], { slotDurationMinutes: 60, bufferMinutes: 0 }, tz);
		const available = filterAvailableSlots(candidates, {
			now: new Date("2026-12-20T00:00:00Z"),
			policy: bufferPolicy,
			bookings: [{ startAt: new Date("2026-12-21T03:00:00Z"), endAt: new Date("2026-12-21T04:00:00Z") }], // 09-10
			blocks: [],
		});
		expect(available.map((slot) => slot.localStartTime)).toEqual(["11:00"]);
	});

	test("respects the advance-booking window", () => {
		const candidates = generateCandidateSlots(date, intervals, policy, tz);
		const available = filterAvailableSlots(candidates, {
			now: new Date("2026-11-01T00:00:00Z"),
			policy,
			bookings: [],
			blocks: [],
		});
		expect(available).toHaveLength(0);
	});
});
