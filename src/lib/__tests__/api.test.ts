import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { handleRouteError, isSameOrigin, readJson, summarizeZodIssues } from "../api";

describe("readJson", () => {
  it("rejects malformed JSON", async () => {
    const req = new Request("http://localhost/api/test", { method: "POST", body: "{" });
    const result = await readJson(req, z.object({ name: z.string() }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      await expect(result.response.json()).resolves.toEqual({ error: "Invalid JSON body" });
    }
  });

  it("returns typed data for valid input", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ name: "Ada" }),
    });
    const result = await readJson(req, z.object({ name: z.string() }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual({ name: "Ada" });
  });

  it("includes field issues for validation failures", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      body: JSON.stringify({ name: 42 }),
    });
    const result = await readJson(req, z.object({ name: z.string() }));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const body = await result.response.json();
      expect(body.error).toBe("Invalid request");
      expect(body.issues[0].path).toBe("name");
    }
  });
});

describe("summarizeZodIssues", () => {
  it("joins nested paths", () => {
    const result = z.object({ user: z.object({ email: z.string().email() }) }).safeParse({
      user: { email: "bad" },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issues = summarizeZodIssues(result.error);
      expect(issues[0].path).toBe("user.email");
      expect(issues[0].message).toMatch(/email/i);
    }
  });
});

describe("isSameOrigin", () => {
  it("allows same-host browser requests", () => {
    const req = new Request("http://localhost/api/test", {
      headers: { origin: "http://localhost", host: "localhost" },
    });
    expect(isSameOrigin(req)).toBe(true);
  });

  it("blocks cross-site browser requests", () => {
    const req = new Request("http://localhost/api/test", {
      headers: { origin: "https://evil.example", host: "localhost" },
    });
    expect(isSameOrigin(req)).toBe(false);
  });

  it("allows non-browser clients that omit Origin", () => {
    const req = new Request("http://localhost/api/test", { headers: { host: "localhost" } });
    expect(isSameOrigin(req)).toBe(true);
  });

  it("rejects an unparseable Origin", () => {
    const req = new Request("http://localhost/api/test", {
      headers: { origin: "not a url", host: "localhost" },
    });
    expect(isSameOrigin(req)).toBe(false);
  });
});

describe("handleRouteError", () => {
  it("never leaks unexpected exception messages", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const response = handleRouteError(new Error("database password is hunter2"), {
        route: "GET /api/test",
        requestId: "req-test",
      });
      expect(response.status).toBe(500);
      const body = await response.json();
      expect(body.error).not.toContain("hunter2");
      expect(body.requestId).toBe("req-test");
    } finally {
      spy.mockRestore();
    }
  });

  it("maps known domain errors to client-safe responses", async () => {
    const error = Object.assign(new Error("Order not found"), { code: "NOT_FOUND" });
    const response = handleRouteError(error, { route: "GET /api/test", requestId: "req-test" });
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "Order not found", requestId: "req-test" });
  });
});
