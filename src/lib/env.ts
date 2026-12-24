import { z } from "zod";
import { logger } from "@/lib/logger";

/**
 * Runtime environment validation.
 *
 * Called once when the server starts (see `src/instrumentation.ts`). In
 * production, missing required variables abort startup instead of failing on
 * the first request. In development they are reported as warnings so `npm run
 * dev` still works with a minimal `.env`.
 *
 * Build-time commands (`next build`) only need dummy values because no server
 * is started; that is why validation is not a module-level side effect.
 */

const booleanString = z.enum(["true", "false"]);

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Database (required in every environment)
  DATABASE_URL: z.string().min(1),
  DIRECT_URL: z.string().min(1).optional(),

  // Auth secret: AUTH_SECRET is preferred, NEXTAUTH_SECRET is the legacy alias.
  AUTH_SECRET: z.string().min(16).optional(),
  NEXTAUTH_SECRET: z.string().min(16).optional(),

  // Public origin used for QR links / metadata.
  NEXT_PUBLIC_APP_URL: z.string().url().optional(),

  // Web push (optional feature)
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: z.string().optional(),
  VAPID_PRIVATE_KEY: z.string().optional(),
  VAPID_SUBJECT: z.string().optional(),

  // Scheduler protection for /api/cron/daily-reset
  CRON_SECRET: z.string().min(16).optional(),

  // Shared login throttling. Without this Redis URL, auth falls back to
  // process-local counters and must only be used for one application instance.
  REDIS_URL: z.string().url().optional(),

  // Reverse-proxy trust and logging
  TRUST_PROXY: booleanString.optional(),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).optional(),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | null = null;

export function validateEnv(): ServerEnv {
  if (cached) return cached;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
    const message = `Invalid environment configuration: ${issues.join("; ")}`;
    if (process.env.NODE_ENV === "production") throw new Error(message);
    logger.warn(message);
    // Fall back to a permissive parse so development can start; required
    // values will still fail at the point of use.
    cached = {
      NODE_ENV: "development",
      DATABASE_URL: process.env.DATABASE_URL ?? "",
    };
    return cached;
  }

  const env = parsed.data;
  const isProduction = env.NODE_ENV === "production";
  const authSecret = env.AUTH_SECRET ?? env.NEXTAUTH_SECRET;

  if (isProduction) {
    if (!authSecret) {
      throw new Error("Missing AUTH_SECRET (or NEXTAUTH_SECRET). Refusing to start in production.");
    }
    if (!env.NEXT_PUBLIC_APP_URL) {
      logger.warn("NEXT_PUBLIC_APP_URL is not set; QR links may use an incorrect origin.");
    }
    if (!env.CRON_SECRET) {
      logger.warn("CRON_SECRET is not set; /api/cron/daily-reset will reject all callers.");
    }
    if (!env.REDIS_URL) {
      logger.warn("REDIS_URL is not set; login throttling will use process-local fallback.");
    }
    if (!env.VAPID_PRIVATE_KEY || !env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) {
      logger.warn("VAPID keys are not set; browser push notifications are disabled.");
    }
  }

  cached = env;
  return env;
}

/** Clear the cache (tests / hot reload). */
export function resetEnvCache(): void {
  cached = null;
}
