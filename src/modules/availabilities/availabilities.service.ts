import { and, asc, eq } from "drizzle-orm";
import * as z from "zod";
import { db, type DbClient } from "../../db/index.js";
import { EXCLUSION_VIOLATION, isPgError } from "../../db/locks.js";
import { businessAvailabilities } from "../../db/schema/index.js";
import AppError from "../../utilities/app-error.js";
import parseWithSchema from "../../utilities/parse-with-schema.js";
import { minutesToTime, timeToMinutes } from "../../utilities/time-zone.js";
import type {
	AvailabilityIntervalDto,
	BusinessAvailability,
	ReplaceAvailabilityPayload,
} from "./availabilities.interface.js";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const TIME_REGEX = /^([01]\d|2[0-4]):([0-5]\d)$/;

const timeSchema = z
	.string()
	.regex(TIME_REGEX, { message: "Time must be in HH:MM (24-hour) format." })
	.transform(timeToMinutes)
	.refine((minutes) => minutes <= 1440, { message: "Time cannot be later than 24:00." });

const intervalSchema = z
	.strictObject({
		dayOfWeek: z.int().min(0).max(6),
		startTime: timeSchema,
		// "00:00" as an end time means midnight at the end of the day (stored as 24:00).
		endTime: timeSchema.transform((minutes) => (minutes === 0 ? 1440 : minutes)),
		isActive: z.boolean().default(true),
	})
	.refine((interval) => interval.startTime < 1440, {
		message: "startTime must be before 24:00.",
		path: ["startTime"],
	})
	.refine((interval) => interval.startTime < interval.endTime, {
		message: "startTime must be before endTime. Split overnight hours across two days.",
		path: ["endTime"],
	});

const replaceAvailabilitySchema = z.strictObject({
	intervals: z.array(intervalSchema).max(7 * 12),
});

type ParsedInterval = z.output<typeof intervalSchema>;

const assertNoOverlaps = (intervals: ParsedInterval[]) => {
	const activeByDay = new Map<number, ParsedInterval[]>();

	for (const interval of intervals) {
		if (!interval.isActive) continue;
		const list = activeByDay.get(interval.dayOfWeek) ?? [];
		list.push(interval);
		activeByDay.set(interval.dayOfWeek, list);
	}

	for (const [day, list] of activeByDay) {
		list.sort((a, b) => a.startTime - b.startTime);
		for (let i = 1; i < list.length; i += 1) {
			const previous = list[i - 1]!;
			const current = list[i]!;
			// Half-open intervals: 07:00-12:00 and 12:00-18:00 do not overlap.
			if (current.startTime < previous.endTime) {
				throw AppError.badRequest(
					`Overlapping availability on ${DAY_NAMES[day]}: ` +
						`${minutesToTime(previous.startTime)}-${minutesToTime(previous.endTime)} and ` +
						`${minutesToTime(current.startTime)}-${minutesToTime(current.endTime)}.`,
				);
			}
		}
	}
};

const toDto = (row: BusinessAvailability): AvailabilityIntervalDto => ({
	id: row.id,
	dayOfWeek: row.dayOfWeek,
	startTime: minutesToTime(timeToMinutes(row.startTime)),
	endTime: minutesToTime(timeToMinutes(row.endTime)),
	isActive: row.isActive,
});

const listByTenantId = async (tenantId: string): Promise<AvailabilityIntervalDto[]> => {
	const rows = await db
		.select()
		.from(businessAvailabilities)
		.where(eq(businessAvailabilities.tenantId, tenantId))
		.orderBy(asc(businessAvailabilities.dayOfWeek), asc(businessAvailabilities.startTime));

	return rows.map(toDto);
};

/** Active intervals for one weekday, as minutes since local midnight, sorted. */
const getActiveIntervalsForDay = async (
	tenantId: string,
	dayOfWeek: number,
	client: DbClient = db,
): Promise<Array<{ startMinutes: number; endMinutes: number }>> => {
	const rows = await client
		.select({
			startTime: businessAvailabilities.startTime,
			endTime: businessAvailabilities.endTime,
		})
		.from(businessAvailabilities)
		.where(
			and(
				eq(businessAvailabilities.tenantId, tenantId),
				eq(businessAvailabilities.dayOfWeek, dayOfWeek),
				eq(businessAvailabilities.isActive, true),
			),
		)
		.orderBy(asc(businessAvailabilities.startTime));

	return rows.map((row) => ({
		startMinutes: timeToMinutes(row.startTime),
		endMinutes: timeToMinutes(row.endTime),
	}));
};

/**
 * Replaces the tenant's entire weekly schedule atomically. Existing bookings are
 * not affected; the new hours only apply to future availability calculations.
 */
const replaceForTenant = async (
	tenantId: string,
	payload: ReplaceAvailabilityPayload,
): Promise<AvailabilityIntervalDto[]> => {
	const { intervals } = parseWithSchema(replaceAvailabilitySchema, payload);
	assertNoOverlaps(intervals);

	let rows: BusinessAvailability[];
	try {
		rows = await db.transaction(async (tx) => {
			await tx
				.delete(businessAvailabilities)
				.where(eq(businessAvailabilities.tenantId, tenantId));

			if (intervals.length === 0) return [];

			return tx
				.insert(businessAvailabilities)
				.values(
					intervals.map((interval) => ({
						tenantId,
						dayOfWeek: interval.dayOfWeek,
						startTime: minutesToTime(interval.startTime),
						endTime: minutesToTime(interval.endTime),
						isActive: interval.isActive,
					})),
				)
				.returning();
		});
	} catch (err) {
		if (isPgError(err, EXCLUSION_VIOLATION)) {
			throw AppError.conflict("Overlapping active availability intervals are not allowed.");
		}
		throw err;
	}

	return rows
		.map(toDto)
		.sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
};

export const availabilitiesServices = {
	listByTenantId,
	getActiveIntervalsForDay,
	replaceForTenant,
};
