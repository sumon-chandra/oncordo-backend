/**
 * Dependency-free timezone helpers built on Intl.
 *
 * Conventions:
 * - A "local date" is a YYYY-MM-DD calendar date in the tenant's IANA timezone.
 * - "Minutes" are minutes since local midnight (0..1440, where 1440 = end of day).
 */

const DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

const getFormatter = (timeZone: string): Intl.DateTimeFormat => {
	let formatter = formatterCache.get(timeZone);
	if (!formatter) {
		formatter = new Intl.DateTimeFormat("en-US", {
			timeZone,
			hourCycle: "h23",
			year: "numeric",
			month: "2-digit",
			day: "2-digit",
			hour: "2-digit",
			minute: "2-digit",
			second: "2-digit",
		});
		formatterCache.set(timeZone, formatter);
	}
	return formatter;
};

export const isValidTimeZone = (timeZone: string): boolean => {
	try {
		new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
		return true;
	} catch {
		return false;
	}
};

interface ZonedParts {
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
}

const getZonedParts = (instant: Date, timeZone: string): ZonedParts => {
	const parts = getFormatter(timeZone).formatToParts(instant);
	const lookup = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((part) => part.type === type)?.value ?? 0);

	return {
		year: lookup("year"),
		month: lookup("month"),
		day: lookup("day"),
		hour: lookup("hour") % 24,
		minute: lookup("minute"),
		second: lookup("second"),
	};
};

/** Offset (ms) of `timeZone` from UTC at the given instant. */
const getOffsetMs = (instant: Date, timeZone: string): number => {
	const p = getZonedParts(instant, timeZone);
	const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	return asUtc - (instant.getTime() - instant.getUTCMilliseconds());
};

export interface LocalDate {
	year: number;
	month: number;
	day: number;
}

export const parseLocalDate = (value: string): LocalDate | null => {
	const match = DATE_REGEX.exec(value);
	if (!match) return null;

	const year = Number(match[1]);
	const month = Number(match[2]);
	const day = Number(match[3]);
	const probe = new Date(Date.UTC(year, month - 1, day));

	if (
		probe.getUTCFullYear() !== year ||
		probe.getUTCMonth() !== month - 1 ||
		probe.getUTCDate() !== day
	) {
		return null;
	}

	return { year, month, day };
};

export const formatLocalDate = ({ year, month, day }: LocalDate): string =>
	`${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** 0 = Sunday ... 6 = Saturday. */
export const getDayOfWeek = ({ year, month, day }: LocalDate): number =>
	new Date(Date.UTC(year, month - 1, day)).getUTCDay();

/** Calendar date of `instant` in `timeZone`. */
export const getLocalDate = (instant: Date, timeZone: string): LocalDate => {
	const p = getZonedParts(instant, timeZone);
	return { year: p.year, month: p.month, day: p.day };
};

/**
 * Converts a wall-clock time (local date + minutes since midnight) in `timeZone`
 * into a UTC instant. Handles DST by re-checking the offset at the candidate.
 */
export const zonedTimeToUtc = (date: LocalDate, minutes: number, timeZone: string): Date => {
	const wallClockAsUtc = Date.UTC(date.year, date.month - 1, date.day, 0, minutes);

	let offset = getOffsetMs(new Date(wallClockAsUtc), timeZone);
	let candidate = wallClockAsUtc - offset;

	const correctedOffset = getOffsetMs(new Date(candidate), timeZone);
	if (correctedOffset !== offset) {
		offset = correctedOffset;
		candidate = wallClockAsUtc - offset;
	}

	return new Date(candidate);
};

/** "HH:MM" or "HH:MM:SS" (as returned by Postgres `time`) to minutes since midnight. */
export const timeToMinutes = (value: string): number => {
	const [hours = "0", minutes = "0"] = value.split(":");
	return Number(hours) * 60 + Number(minutes);
};

/** Minutes since midnight to "HH:MM" (1440 -> "24:00"). */
export const minutesToTime = (totalMinutes: number): string => {
	const hours = Math.floor(totalMinutes / 60);
	const minutes = totalMinutes % 60;
	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};
