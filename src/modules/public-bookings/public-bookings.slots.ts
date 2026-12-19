import {
	formatLocalDate,
	minutesToTime,
	zonedTimeToUtc,
	type LocalDate,
} from "../../utilities/time-zone.js";

/**
 * Pure slot-generation logic (no I/O) so it can be unit-tested in isolation.
 * All time ranges are half-open: [start, end).
 */

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export interface WorkingInterval {
	startMinutes: number;
	endMinutes: number;
}

export interface TimeRange {
	startAt: Date;
	endAt: Date;
}

export interface SlotPolicy {
	slotDurationMinutes: number;
	bufferMinutes: number;
	minimumNoticeMinutes: number;
	advanceBookingDays: number;
}

export interface Slot extends TimeRange {
	localDate: string;
	localStartTime: string;
	localEndTime: string;
}

/** Steps 2–3: candidate slots from the day's working hours and the fixed duration. */
export const generateCandidateSlots = (
	date: LocalDate,
	intervals: WorkingInterval[],
	policy: Pick<SlotPolicy, "slotDurationMinutes" | "bufferMinutes">,
	timeZone: string,
): Slot[] => {
	const duration = policy.slotDurationMinutes;
	const step = duration + policy.bufferMinutes;
	const localDate = formatLocalDate(date);
	const slots: Slot[] = [];
	const seen = new Set<number>();

	for (const interval of intervals) {
		for (
			let start = interval.startMinutes;
			start + duration <= interval.endMinutes;
			start += step
		) {
			const startAt = zonedTimeToUtc(date, start, timeZone);
			const endAt = zonedTimeToUtc(date, start + duration, timeZone);

			// Skip duplicates/invalid ranges that DST transitions can produce.
			if (endAt <= startAt || seen.has(startAt.getTime())) continue;
			seen.add(startAt.getTime());

			slots.push({
				startAt,
				endAt,
				localDate,
				localStartTime: minutesToTime(start),
				localEndTime: minutesToTime(start + duration),
			});
		}
	}

	return slots.sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
};

/** Steps 4–7: drop slots violating notice/advance window or overlapping bookings/blocks. */
export const filterAvailableSlots = (
	candidates: Slot[],
	options: {
		now: Date;
		policy: SlotPolicy;
		bookings: TimeRange[];
		blocks: TimeRange[];
	},
): Slot[] => {
	const { now, policy, bookings, blocks } = options;
	const earliestStart = now.getTime() + policy.minimumNoticeMinutes * MINUTE_MS;
	const latestStart = now.getTime() + policy.advanceBookingDays * DAY_MS;
	const bufferMs = policy.bufferMinutes * MINUTE_MS;

	return candidates.filter((slot) => {
		const start = slot.startAt.getTime();
		const end = slot.endAt.getTime();

		if (start < earliestStart || start > latestStart) return false;

		const overlapsBooking = bookings.some(
			(booking) =>
				start < booking.endAt.getTime() + bufferMs && end + bufferMs > booking.startAt.getTime(),
		);
		if (overlapsBooking) return false;

		const overlapsBlock = blocks.some(
			(block) => start < block.endAt.getTime() && end > block.startAt.getTime(),
		);
		return !overlapsBlock;
	});
};
