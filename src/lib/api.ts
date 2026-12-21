import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Prisma } from "@prisma/client";
import { logger, newRequestId, type LogContext } from "@/lib/logger";
import { isSameOrigin } from "@/lib/http";

export { isSameOrigin };

/**
 * Shared API helpers.
 *
 * Every route handler should:
 *  1. parse input with `readJson` (never trust `req.json()` directly),
 *  2. return `apiError` for expected failures,
 *  3. funnel unexpected errors through `handleRouteError` so clients receive a
 *     safe message while the server logs structured diagnostics.
 */

export function apiError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function apiJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

type JsonResult<T> = { ok: true; data: T } | { ok: false; response: NextResponse };

/** Parse + validate a JSON body. Returns a ready-to-return 400 on failure. */
export async function readJson<T>(req: Request, schema: ZodType<T>): Promise<JsonResult<T>> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { ok: false, response: apiError("Invalid JSON body", 400) };
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return {
      ok: false,
      response: apiError("Invalid request", 400, { issues: summarizeZodIssues(parsed.error) }),
    };
  }
  return { ok: true, data: parsed.data };
}

export function summarizeZodIssues(error: ZodError): { path: string; message: string }[] {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
  }));
}

interface RouteErrorContext extends LogContext {
  route: string;
}

/**
 * Convert any thrown value into a safe HTTP response and a structured log line.
 * Internal exception messages are never echoed to the client.
 */
export function handleRouteError(error: unknown, context: RouteErrorContext): NextResponse {
  const requestId = context.requestId ?? newRequestId();

  if (error instanceof ZodError) {
    return apiError("Invalid request", 400, { issues: summarizeZodIssues(error), requestId });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        return apiError("That record already exists.", 409, { requestId });
      case "P2025":
        return apiError("Record not found.", 404, { requestId });
      case "P2003":
        return apiError("Related record is missing.", 400, { requestId });
      default:
        break;
    }
    logger.error("Database request failed", { ...context, requestId, code: error.code }, error);
    return apiError("Something went wrong. Please try again.", 500, { requestId });
  }

  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : String(error);
  const isClientError = typeof code === "string" && ["NOT_FOUND", "TERMINAL", "PENDING_ORDER", "INVALID_TRANSITION", "INVALID_QUANTITY", "NOT_EDITABLE", "PRICE_ON_REQUEST"].includes(code);

  if (isClientError) {
    return apiError(message, code === "NOT_FOUND" ? 404 : 409, { requestId });
  }

  logger.error("Unhandled route error", { ...context, requestId }, error);
  return apiError("Something went wrong. Please try again.", 500, { requestId });
}
