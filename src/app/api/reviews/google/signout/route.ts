import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/http";
import { clearReviewer } from "@/lib/reviewer-auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
  }
  await clearReviewer();
  return NextResponse.json({ ok: true });
}
