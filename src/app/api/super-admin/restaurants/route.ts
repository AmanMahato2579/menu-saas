import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { slugify } from "@/lib/utils";
import { getPlatformSettings } from "@/lib/settings";
import { logActivity } from "@/lib/activity";
import { findPackage } from "@/lib/packages";

const schema = z.object({
  name: z.string().min(2),
  ownerName: z.string().min(1),
  ownerEmail: z.string().email(),
  tempPassword: z.string().min(6),
  tableCount: z.number().int().min(0).max(200).optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  description: z.string().max(1000).optional(),
  plan: z.string().max(64).optional().nullable(),
  accountType: z.enum(["RESTAURANT", "RESORT"]).optional(),
  packageId: z.enum(["menu_view", "menu_order", "restaurant_full"]).optional(),
  durationDays: z.number().int().min(1).max(3650).optional(),
  starNumber: z.number().int().min(1).max(10).nullable().optional(),
});

async function isSuperAdmin() {
  const session = await auth();
  return (session?.user as { role?: string })?.role === "SUPER_ADMIN";
}

export async function POST(req: Request) {
  if (!(await isSuperAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { name, ownerName, ownerEmail, tempPassword, phone, address, description, plan, accountType, packageId, durationDays, starNumber } = parsed.data;
  const settings = await getPlatformSettings();
  const tableCount = parsed.data.tableCount ?? settings.defaultTableLimit;

  const planId = plan?.trim() || "";
  if (starNumber && planId && planId !== "STAR") {
    return NextResponse.json({ error: "A restaurant with a star number must be on the STAR plan." }, { status: 400 });
  }
  if (planId) {
    const exists = await prisma.plan.findUnique({ where: { id: planId }, select: { id: true } });
    if (!exists) return NextResponse.json({ error: "That plan does not exist. Create it in Plans & Pricing first." }, { status: 400 });
  }
  if (starNumber) {
    const taken = await prisma.restaurant.findFirst({ where: { starNumber } });
    if (taken) return NextResponse.json({ error: `Star #${starNumber} is already assigned to ${taken.name}.` }, { status: 409 });
  }

  // Generate unique slug
  let slug = slugify(name);
  const existing = await prisma.restaurant.findUnique({ where: { slug } });
  if (existing) slug = `${slug}-${Date.now().toString(36)}`;

  const passwordHash = await bcrypt.hash(tempPassword, 12);

  const pkg = findPackage(packageId);
  const isStar = starNumber != null;
  const effectivePlan = isStar ? "STAR" : (planId || pkg?.plan || "STAR");
  const featureOverrides =
    pkg && !isStar && !planId
      ? JSON.stringify(Object.fromEntries(pkg.featureOff.map((key) => [key, false])))
      : null;
  const expiry =
    settings.newRestaurantNeverExpires || isStar
      ? null
      : new Date(Date.now() + (durationDays ?? pkg?.defaultDays ?? settings.defaultSubscriptionDays) * 86400000);

  // Create restaurant + owner + tables in a transaction
  const result = await prisma.$transaction(async (tx) => {
    const restaurant = await tx.restaurant.create({
      data: {
        name,
        slug,
        phone,
        address,
        description,
        tableLimit: tableCount,
        accountType: accountType ?? (planId === "RESORT" ? "RESORT" : "RESTAURANT"),
        plan: effectivePlan,
        featureOverrides,
        // Booking access still needs the plan's "bookings" feature; this flag
        // is the restaurant-level switch on top of that.
        bookingsEnabled: true,
        starNumber,
        subscriptionStatus: "ACTIVE",
        subscriptionStart: new Date(),
        subscriptionExpiresAt: expiry,
        neverExpires: isStar || settings.newRestaurantNeverExpires,
        autoOff: settings.newRestaurantAutoOff,
      },
    });

    const user = await tx.user.create({
      data: {
        name: ownerName,
        email: ownerEmail,
        passwordHash,
        role: "RESTAURANT_ADMIN",
        restaurantId: restaurant.id,
      },
    });

    // Create tables
    if (tableCount > 0) {
      await tx.table.createMany({
        data: Array.from({ length: tableCount }, (_, i) => ({
          restaurantId: restaurant.id,
          tableNumber: i + 1,
        })),
      });
    }

    return { restaurant, user };
  });

  await logActivity("restaurant_created", {
    restaurantId: result.restaurant.id,
    restaurantName: result.restaurant.name,
    detail: isStar
      ? `Star founding assignment #${starNumber}`
      : `${pkg ? `Package: ${pkg.name} · ` : ""}Plan: ${result.restaurant.plan}${durationDays ? ` · ${durationDays} days` : ""}`,
  });
  if (isStar) {
    await logActivity("star_assigned", {
      restaurantId: result.restaurant.id,
      restaurantName: result.restaurant.name,
      detail: `Star #${starNumber}`,
    });
  }

  const owner = {
    id: result.user.id,
    name: result.user.name,
    email: result.user.email,
    role: result.user.role,
    restaurantId: result.user.restaurantId,
  };
  return NextResponse.json(
    { restaurant: result.restaurant, user: owner },
    { status: 201 }
  );
}