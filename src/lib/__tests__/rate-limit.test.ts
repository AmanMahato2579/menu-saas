import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientIp, rateLimit, rateLimitRemaining, resetRateLimits } from "../rate-limit";

function requestWith(headers: Record<string, string>): Request {
  return new Request("http://localhost/api/test", { headers });
}

describe("rateLimit", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("allows up to the limit and then rejects", () => {
    expect(rateLimit("key", 2, 60_000)).toBe(true);
    expect(rateLimit("key", 2, 60_000)).toBe(true);
    expect(rateLimit("key", 2, 60_000)).toBe(false);
    expect(rateLimitRemaining("key", 2)).toBe(0);
  });

  it("keeps counters separate per key", () => {
    expect(rateLimit("a", 1, 60_000)).toBe(true);
    expect(rateLimit("a", 1, 60_000)).toBe(false);
    expect(rateLimit("b", 1, 60_000)).toBe(true);
  });

  it("starts a fresh window after expiry", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
      expect(rateLimit("expiry", 1, 1_000)).toBe(true);
      expect(rateLimit("expiry", 1, 1_000)).toBe(false);
      vi.setSystemTime(new Date("2026-01-01T00:00:02Z"));
      expect(rateLimit("expiry", 1, 1_000)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("clientIp", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("prefers x-real-ip and strips an IPv6-mapped prefix", () => {
    vi.stubEnv("TRUST_PROXY", "true");
    expect(clientIp(requestWith({ "x-real-ip": "::ffff:203.0.113.9" }))).toBe("203.0.113.9");
  });

  it("uses the rightmost x-forwarded-for hop, never the spoofable leftmost value", () => {
    vi.stubEnv("TRUST_PROXY", "true");
    const req = requestWith({ "x-forwarded-for": "1.1.1.1, 203.0.113.10" });
    expect(clientIp(req)).toBe("203.0.113.10");
  });

  it("strips a port suffix", () => {
    vi.stubEnv("TRUST_PROXY", "true");
    expect(clientIp(requestWith({ "x-real-ip": "203.0.113.11:443" }))).toBe("203.0.113.11");
  });

  it("ignores proxy headers when TRUST_PROXY=false", () => {
    vi.stubEnv("TRUST_PROXY", "false");
    expect(clientIp(requestWith({ "x-real-ip": "203.0.113.12" }))).toBe("unknown");
  });

  it("falls back to a shared bucket when no address is available", () => {
    vi.stubEnv("TRUST_PROXY", "true");
    expect(clientIp(requestWith({}))).toBe("unknown");
  });
});
