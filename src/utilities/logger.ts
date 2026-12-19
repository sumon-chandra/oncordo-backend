import envConfigs from "../configs/env-configs.js";

type LogLevel = "debug" | "info" | "warn" | "error" | "silent";

const LEVEL_PRIORITY: Record<LogLevel, number> = {
	debug: 10,
	info: 20,
	warn: 30,
	error: 40,
	silent: 100,
};

const SENSITIVE_KEY_PATTERN = /(password|token|secret|cookie|authorization|apikey|api_key)/i;

const resolveLogLevel = (): LogLevel => {
	const configured = envConfigs.logLevel.toLowerCase() as LogLevel;
	if (configured in LEVEL_PRIORITY) return configured;
	if (envConfigs.nodeEnv === "test") return "silent";
	return envConfigs.nodeEnv === "production" ? "info" : "debug";
};

const redactMeta = (meta?: Record<string, unknown>): Record<string, unknown> | undefined => {
	if (!meta) return undefined;

	const safe: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(meta)) {
		if (value === undefined) continue;
		safe[key] = SENSITIVE_KEY_PATTERN.test(key) ? "[REDACTED]" : value;
	}
	return safe;
};

const write = (level: Exclude<LogLevel, "silent">, message: string, meta?: Record<string, unknown>) => {
	if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[resolveLogLevel()]) return;

	const entry = {
		timestamp: new Date().toISOString(),
		level,
		message,
		...redactMeta(meta),
	};

	const line = JSON.stringify(entry);
	if (level === "error") {
		console.error(line);
	} else if (level === "warn") {
		console.warn(line);
	} else {
		console.log(line);
	}
};

export const logger = {
	debug: (message: string, meta?: Record<string, unknown>) => write("debug", message, meta),
	info: (message: string, meta?: Record<string, unknown>) => write("info", message, meta),
	warn: (message: string, meta?: Record<string, unknown>) => write("warn", message, meta),
	error: (message: string, meta?: Record<string, unknown>) => write("error", message, meta),
};
