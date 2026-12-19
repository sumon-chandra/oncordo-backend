import status from "http-status";
import type * as z from "zod";
import AppError from "./app-error.js";

/**
 * Parses untrusted input with a zod schema and converts failures into a
 * 400 VALIDATION_ERROR AppError with per-field issues in `meta`.
 */
const parseWithSchema = <T extends z.ZodType>(schema: T, input: unknown): z.output<T> => {
	const result = schema.safeParse(input);

	if (!result.success) {
		const issues = result.error.issues.map((issue) => ({
			path: issue.path.join("."),
			message: issue.message,
		}));

		throw new AppError({
			statusCode: status.BAD_REQUEST,
			message: issues[0]
				? `Validation failed: ${issues[0].path ? `${issues[0].path} — ` : ""}${issues[0].message}`
				: "Validation failed.",
			code: "VALIDATION_ERROR",
			meta: { issues },
		});
	}

	return result.data;
};

export default parseWithSchema;
