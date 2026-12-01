// Next.js instrumentation hook — runs once when a server instance starts.
// https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation

export async function register() {
  // Validation only makes sense in the Node.js runtime (Edge has no full env).
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { validateEnv } = await import("@/lib/env");
  const { logger } = await import("@/lib/logger");

  validateEnv();
  logger.info("Server started", {
    nodeEnv: process.env.NODE_ENV,
    nextRuntime: process.env.NEXT_RUNTIME,
  });
}

/**
 * Central server-error hook. This is the single place where uncaught errors in
 * Server Components, Route Handlers and Server Actions are reported, so an
 * error-tracking provider (Sentry, GlitchTip, …) can be wired in here without
 * touching every route.
 */
export function onRequestError(
  error: unknown,
  request: { path: string; method: string },
  context: { routerKind: string; routePath: string; routeType: string }
) {
  // Import dynamically: this hook runs in the Node runtime and must stay light.
  const message = error instanceof Error ? error.message : String(error);
  const digest = (error as { digest?: string } | null)?.digest;

  console.error(
    JSON.stringify({
      level: "error",
      time: new Date().toISOString(),
      message: "Unhandled request error",
      request: { path: request?.path, method: request?.method },
      context,
      error: { message, digest },
    })
  );
}
