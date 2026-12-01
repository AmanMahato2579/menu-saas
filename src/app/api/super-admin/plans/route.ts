import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ALL_FEATURE_KEYS,
  ALL_FEATURES_MARKER,
  NEW_PLAN_FEATURE_KEYS,
  isValidPlanId,
  planIdFromName,
} from "@/lib/plan-catalog";
import { logActivity } from "@/lib/activity";

async function isSuperAdmin() {
  const session = await auth();
  return (session?.user as { role?: string })?.role === "SUPER_ADMIN";
}

const FEATURE_VALUES = [...ALL_FEATURE_KEYS, ALL_FEATURES_MARKER] as const;

const featureKeysSchema = z.union([
  z.array(z.enum(FEATURE_VALUES)),
  z.literal(ALL_FEATURES_MARKER),
]);

const limitKeysSchema = z.record(z.string(), z.number().int().min(0)).refine((v) => "qrTables" in v, {
  message: "limitKeys must include qrTables",
});

const patchSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(1000).nullable().optional(),
  priceMonthly: z.number().min(0).nullable().optional(),
  priceYearly: z.number().min(0).nullable().optional(),
  featureKeys: featureKeysSchema.optional(),
  limitKeys: limitKeysSchema.optional(),
  isVisible: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

const createSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(1000).nullable().optional(),
  priceMonthly: z.number().min(0).nullable().optional(),
  priceYearly: z.number().min(0).nullable().optional(),
  featureKeys: featureKeysSchema.optional(),
  limitKeys: limitKeysSchema.optional(),
  isVisible: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).optional(),
});

export async function GET() {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [plans, usage] = await Promise.all([
    prisma.plan.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    prisma.restaurant.groupBy({ by: ["plan"], _count: { _all: true } }),
  ]);
  const counts = new Map(usage.map((row) => [row.plan, row._count._all]));

  return NextResponse.json(
    plans.map((plan) => ({ ...plan, restaurantCount: counts.get(plan.id) ?? 0 }))
  );
}

export async function POST(req: Request) {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a plan name and valid settings", details: parsed.error.flatten() }, { status: 400 });
  }

  const { name, ...rest } = parsed.data;
  const base = planIdFromName(name);
  let id = base;
  for (let n = 2; await prisma.plan.findUnique({ where: { id } }); n++) {
    id = `${base}_${n}`;
  }

  const top = await prisma.plan.findFirst({ orderBy: { sortOrder: "desc" }, select: { sortOrder: true } });

  const plan = await prisma.plan.create({
    data: {
      id,
      name,
      description: rest.description ?? null,
      priceMonthly: rest.priceMonthly ?? null,
      priceYearly: rest.priceYearly ?? null,
      featureKeys: JSON.stringify(rest.featureKeys ?? NEW_PLAN_FEATURE_KEYS),
      limitKeys: JSON.stringify(rest.limitKeys ?? { qrTables: 10 }),
      isVisible: rest.isVisible ?? true,
      isActive: rest.isActive ?? true,
      sortOrder: rest.sortOrder ?? (top?.sortOrder ?? 0) + 10,
    },
  });

  await logActivity("plan_created", { detail: `Plan "${plan.name}" (${plan.id}) created` });
  return NextResponse.json({ ...plan, restaurantCount: 0 }, { status: 201 });
}

export async function PATCH(req: Request) {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { id, ...data } = parsed.data;
  if (!isValidPlanId(id)) return NextResponse.json({ error: "Invalid plan id" }, { status: 400 });

  const plan = await prisma.plan.findUnique({ where: { id } });
  if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });

  const update: Record<string, unknown> = {};
  for (const key of ["name", "description", "priceMonthly", "priceYearly", "isVisible", "isActive", "sortOrder"] as const) {
    if (data[key] !== undefined) update[key] = data[key];
  }
  if (data.featureKeys !== undefined) update.featureKeys = JSON.stringify(data.featureKeys);
  if (data.limitKeys !== undefined) update.limitKeys = JSON.stringify(data.limitKeys);

  const updated = await prisma.plan.update({ where: { id }, data: update });

  await logActivity("plan_updated", { detail: `Plan ${id} configuration updated` });
  return NextResponse.json(updated);
}

export async function DELETE(req: Request) {
  if (!(await isSuperAdmin())) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = new URL(req.url).searchParams.get("id");
  if (!id || !isValidPlanId(id)) return NextResponse.json({ error: "Invalid plan id" }, { status: 400 });

  const plan = await prisma.plan.findUnique({ where: { id } });
  if (!plan) return NextResponse.json({ error: "Plan not found" }, { status: 404 });

  const inUse = await prisma.restaurant.count({ where: { plan: id } });
  if (inUse > 0) {
    return NextResponse.json(
      {
        error: `This plan is still used by ${inUse} restaurant${inUse === 1 ? "" : "s"}. Move them to another plan first.`,
      },
      { status: 409 }
    );
  }

  await prisma.plan.delete({ where: { id } });
  await logActivity("plan_deleted", { detail: `Plan "${plan.name}" (${plan.id}) deleted` });
  return NextResponse.json({ success: true });
}
