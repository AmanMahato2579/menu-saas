// Minimal in-process rate limiter (fixed window per key). Sufficient for a
// single-instance deployment; swap for a shared store (Redis/Upstash) when
// running multiple replicas, otherwise each instance keeps its own counters.
//
// NOTE: the limiter is a defence-in-depth control, not a security boundary.
// Authorisation and validation must always be enforced independently.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 20_000;

/**
 * Drop expired buckets; if pressure persists, evict the oldest entries.
 * Never call `clear()` — that would let an attacker reset every counter by
 * flooding the limiter with unique keys.
 */
function prune(now: number): void {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
  if (buckets.size < MAX_BUCKETS) return;
  const overflow = buckets.size - MAX_BUCKETS + 1;
  let removed = 0;
  for (const key of buckets.keys()) {
    buckets.delete(key);
    if (++removed >= overflow) break;
  }
}

/** Returns true when the request for `key` is within `limit` per `windowMs`. */
export function rateLimit(key: string, limit = 10, windowMs = 60_000): boolean {
  const now = Date.now();
  prune(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

/** Remaining requests in the current window (diagnostics/tests). */
export function rateLimitRemaining(key: string, limit = 10): number {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= Date.now()) return limit;
  return Math.max(0, limit - bucket.count);
}

/** Test helper — resets all counters. */
export function resetRateLimits(): void {
  buckets.clear();
}

function firstHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const first = value.split(",")[0]?.trim();
  return first || null;
}

function lastHeaderValue(value: string | null): string | null {
  if (!value) return null;
  const parts = value
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts[parts.length - 1] : null;
}

function normalizeIp(value: string): string {
  // Strip IPv6-mapped IPv4 prefix and any port suffix (1.2.3.4:5678).
  const trimmed = value.trim();
  if (trimmed.startsWith("::ffff:")) return trimmed.slice(7);
  if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(trimmed)) return trimmed.split(":")[0];
  return trimmed;
}

/**
 * Best-effort client IP.
 *
 * Trust model:
 *  - `x-real-ip` is set by our reverse proxy (nginx) and cannot be spoofed by
 *    clients that reach the app through it.
 *  - `x-forwarded-for` is append-only through proxies, so the RIGHTMOST entry
 *    is the one added by the nearest trusted proxy. The leftmost value is
 *    attacker-controlled and must not be trusted.
 *  - `cf-connecting-ip` is only meaningful behind Cloudflare; it is used last.
 *
 * Set `TRUST_PROXY=false` when the app is exposed directly (no proxy) so these
 * headers are ignored entirely. Compose binds the container to 127.0.0.1, so
 * the proxy is the only reachable path in production.
 */
export function clientIp(req: Request): string {
  if (process.env.TRUST_PROXY !== "false") {
    const real = firstHeaderValue(req.headers.get("x-real-ip"));
    if (real) return normalizeIp(real);

    const forwarded = lastHeaderValue(req.headers.get("x-forwarded-for"));
    if (forwarded) return normalizeIp(forwarded);

    const cf = firstHeaderValue(req.headers.get("cf-connecting-ip"));
    if (cf) return normalizeIp(cf);
  }

  // No trusted address available (direct dev traffic, health checks). All
  // such callers share a bucket rather than being treated as unlimited.
  return "unknown";
}
