import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import type { AdminUser } from "@/types";

const subscribeSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url(),
});

export async function POST(req: Request) {
  const session = await auth();
  const user = session?.user as unknown as AdminUser | undefined;
  const restaurantId = user?.restaurantId;
  if (!restaurantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = subscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid subscription" }, { status: 400 });
  }

  const { endpoint, keys } = parsed.data;
  const userAgent = req.headers.get("user-agent") ?? undefined;

  // `endpoint` is globally unique. Never upsert it blindly: a tenant could
  // otherwise overwrite another tenant's subscription and reassign its
  // restaurantId. Claim ownership only for a new endpoint; update only rows we
  // already own.
  const existing = await prisma.pushSubscription.findUnique({
    where: { endpoint },
    select: { restaurantId: true },
  });
  if (existing && existing.restaurantId !== restaurantId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (existing) {
    await prisma.pushSubscription.update({
      where: { endpoint },
      data: { p256dh: keys.p256dh, auth: keys.auth, userAgent },
    });
  } else {
    await prisma.pushSubscription.create({
      data: { restaurantId, endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent },
    });
  }

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request) {
  const session = await auth();
  const user = session?.user as unknown as AdminUser | undefined;
  const restaurantId = user?.restaurantId;
  if (!restaurantId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = unsubscribeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  await prisma.pushSubscription.deleteMany({
    where: { endpoint: parsed.data.endpoint, restaurantId },
  });

  return NextResponse.json({ success: true });
}
