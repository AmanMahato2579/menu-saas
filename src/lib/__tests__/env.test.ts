import { afterEach, describe, expect, it, vi } from "vitest";
import { resetEnvCache, validateEnv } from "../env";

describe("validateEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetEnvCache();
  });

  it("accepts a minimal development configuration", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db");
    const env = validateEnv();
    expect(env.DATABASE_URL).toContain("postgresql://");
  });

  it("refuses to start production without an auth secret", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db");
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => validateEnv()).toThrow(/AUTH_SECRET/);
  });

  it("accepts production with an auth secret", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db");
    vi.stubEnv("AUTH_SECRET", "a".repeat(32));
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://menu.example.com");
    vi.stubEnv("CRON_SECRET", "c".repeat(32));
    expect(validateEnv().NODE_ENV).toBe("production");
  });

  it("falls back with a warning instead of crashing development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("DATABASE_URL", "");
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const env = validateEnv();
      expect(env.DATABASE_URL).toBe("");
      expect(spy).toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
