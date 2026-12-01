/**
 * Small HTTP helpers shared by the Edge proxy and Node route handlers.
 * Must stay free of Node-only / Prisma imports so it can run on the Edge.
 */

/** Reject cross-site state-changing requests for cookie-authenticated APIs. */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) {
    // Non-browser clients (curl, cron, server-to-server) may omit Origin. They
    // still need a valid session cookie, which a cross-site browser cannot read.
    return true;
  }

  const host = req.headers.get("host");
  if (!host) return false;

  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isSafeMethod(method: string): boolean {
  return SAFE_METHODS.has(method.toUpperCase());
}
