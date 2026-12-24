import { afterEach, describe, expect, it } from "vitest";
import {
  clearEmailLoginFailures,
  consumeLoginIpWindow,
  isEmailLoginLocked,
  recordEmailLoginFailure,
} from "../login-throttle";

describe("login throttle fallbacks", () => {
  afterEach(async () => {
    await clearEmailLoginFailures("throttle-test@example.com");
  });

  it("locks an email after five failures", async () => {
    const email = "throttle-test@example.com";
    await clearEmailLoginFailures(email);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await recordEmailLoginFailure(email);
    }

    await expect(isEmailLoginLocked(email)).resolves.toBe(true);
  });

  it("allows an IP only up to the fixed-window limit", async () => {
    const ip = "203.0.113.10";
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await expect(consumeLoginIpWindow(ip, 30, 60_000)).resolves.toBe(true);
    }
    await expect(consumeLoginIpWindow(ip, 30, 60_000)).resolves.toBe(false);
  });
});
