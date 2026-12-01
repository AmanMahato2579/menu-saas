// Structured application logger.
//
// In production each line is a single JSON object so log shippers (Docker
// json-file → Loki/CloudWatch/etc.) can parse it. In development it prints a
// compact human-readable line. No secrets, request bodies or stack traces of
// user data are ever logged — only identifiers and error metadata.

type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function minLevel(): LogLevel {
  const configured = (process.env.LOG_LEVEL ?? "").toLowerCase();
  if (configured === "debug" || configured === "info" || configured === "warn" || configured === "error") {
    return configured;
  }
  return process.env.NODE_ENV === "production" ? "info" : "debug";
}

export interface LogContext {
  requestId?: string;
  route?: string;
  method?: string;
  status?: number;
  durationMs?: number;
  userId?: string;
  restaurantId?: string;
  code?: string;
  [key: string]: unknown;
}

function serializeError(error: unknown): Record<string, unknown> | undefined {
  if (!error) return undefined;
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      // Stack is useful server-side but never returned to clients.
      stack: process.env.NODE_ENV === "production" ? undefined : error.stack,
      code: (error as { code?: string }).code,
    };
  }
  return { message: String(error) };
}

export function logEvent(level: LogLevel, message: string, context: LogContext = {}, error?: unknown): void {
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[minLevel()]) return;

  const payload: Record<string, unknown> = {
    level,
    time: new Date().toISOString(),
    message,
    ...context,
  };
  const errorInfo = serializeError(error);
  if (errorInfo) payload.error = errorInfo;

  const line = process.env.NODE_ENV === "production" ? JSON.stringify(payload) : formatDev(payload);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

function formatDev(payload: Record<string, unknown>): string {
  const { level, time, message, ...rest } = payload;
  const parts = Object.entries(rest)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${typeof value === "object" ? JSON.stringify(value) : String(value)}`);
  return `[${time} ${String(level).toUpperCase()}] ${message}${parts.length ? " " + parts.join(" ") : ""}`;
}

export const logger = {
  debug: (message: string, context?: LogContext) => logEvent("debug", message, context),
  info: (message: string, context?: LogContext) => logEvent("info", message, context),
  warn: (message: string, context?: LogContext, error?: unknown) => logEvent("warn", message, context, error),
  error: (message: string, context?: LogContext, error?: unknown) => logEvent("error", message, context, error),
};

/** Short correlation id for a single request (not cryptographically sensitive). */
export function newRequestId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  return `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
