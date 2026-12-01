// End-to-end checks for the two new account templates:
//   1. Resort          — static menu + read-only service catalogue
//   2. Restaurant/Pool — view-only menu, hourly game tables, pool memberships
//
// Usage: node --env-file=.env scripts/e2e-account-templates.mjs
// Requires the seeded accounts (npm run db:seed) and a dev server on :3000.

import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const SUPER_EMAIL = process.env.E2E_SUPER_EMAIL ?? "admin@menusaas.com";
const SUPER_PASSWORD = process.env.E2E_SUPER_PASSWORD ?? "Admin123!";
const POOL_EMAIL = "poolhouse@demo.com";
const POOL_PASSWORD = "Owner123!";

const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });

const results = [];
const createdBookingIds = [];

function mark(ok, name, detail) {
  results.push({ name, ok });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  —  " + detail : ""}`);
}

async function step(name, fn) {
  try {
    const detail = await fn();
    mark(true, name, detail);
    return true;
  } catch (e) {
    mark(false, name, e?.message ?? String(e));
    return false;
  }
}

function cookieJar() {
  return new Map();
}
function jarCookie(jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}
function storeCookies(jar, res) {
  const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
  for (const sc of setCookies) {
    const pair = sc.split(";")[0];
    const idx = pair.indexOf("=");
    if (idx > 0) jar.set(pair.slice(0, idx).trim(), pair.slice(idx + 1));
  }
}

let requestCounter = 0;
async function req(method, path, { jar, json, query, ip } = {}) {
  const url = new URL(path, BASE);
  if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
  const headers = {
    Accept: "application/json",
    // Unique IP per request keeps the in-process rate limiter from interfering.
    "x-forwarded-for": ip ?? `e2e-template-${++requestCounter}`,
  };
  if (jar && jar.size) headers.Cookie = jarCookie(jar);
  let body;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  }
  const res = await fetch(url, { method, headers, body, redirect: "manual" });
  storeCookies(jar ?? cookieJar(), res);
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    /* HTML response */
  }
  return { status: res.status, location: res.headers.get("location"), body: parsed, text };
}

async function login(email, password) {
  const jar = cookieJar();
  const csrf = await req("GET", "/api/auth/csrf", { jar });
  if (csrf.status !== 200) throw new Error(`csrf failed: ${csrf.status}`);

  // Credentials flow needs form encoding; build it directly so the helper stays small.
  const form = new URLSearchParams({
    email,
    password,
    csrfToken: csrf.body.csrfToken,
    callbackUrl: `${BASE}/admin`,
  });
  const res = await fetch(new URL("/api/auth/callback/credentials", BASE), {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: jarCookie(jar),
      "x-forwarded-for": "e2e-template-auth",
      "X-Auth-Return-Redirect": "1",
    },
    body: form.toString(),
    redirect: "manual",
  });
  storeCookies(jar, res);
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* redirect response */
  }
  const okJson = typeof body?.url === "string" && !String(body.url).includes("error=");
  const okRedirect = res.status >= 300 && res.status < 400 && !String(res.headers.get("location") ?? "").includes("error=");
  if (!okJson && !okRedirect) throw new Error(`credentials rejected (${res.status})`);

  const session = await req("GET", "/api/auth/session", { jar });
  return { jar, session: session.body };
}

function futureDate(days) {
  return new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
}

const RESORT_SLUG = "sunrise-resort";
const POOL_SLUG = "lakeside-pool-house";
const RESORT_TABLE = "sunrise-resort-table-1";
const POOL_TABLE = "lakeside-pool-house-table-1";
const DATE = futureDate(9);

let refs = null;
let superJar = null;
let poolJar = null;
let planCleanupId = null;
let cleanupRestaurantId = null;
let cleanupOwnerEmail = null;

try {
  console.log("== Reference data ==");
  await step("seeded accounts, services and plans exist", async () => {
    const resort = await prisma.restaurant.findUnique({ where: { slug: RESORT_SLUG } });
    const pool = await prisma.restaurant.findUnique({ where: { slug: POOL_SLUG } });
    if (!resort || !pool) throw new Error("seeded accounts missing");
    if (resort.accountType !== "RESORT") throw new Error(`resort accountType=${resort.accountType}`);
    if (resort.plan !== "RESORT") throw new Error(`resort plan=${resort.plan}`);
    if (pool.plan !== "POOL_HOUSE") throw new Error(`pool plan=${pool.plan}`);

    const resortServices = await prisma.bookableService.findMany({ where: { restaurantId: resort.id } });
    if (resortServices.length !== 6) throw new Error(`resort services=${resortServices.length}`);
    if (resortServices.some((s) => s.isBookable)) throw new Error("resort has a bookable service");

    const poolServices = await prisma.bookableService.findMany({
      where: { restaurantId: pool.id },
      include: { plans: true },
    });
    const poolTables = poolServices.filter((s) => s.type === "TABLE_GAME");
    if (poolTables.length !== 4) throw new Error(`game tables=${poolTables.length}`);
    const swimming = poolServices.find((s) => s.type === "POOL");
    if (!swimming) throw new Error("swimming pool service missing");
    const planNames = swimming.plans.map((p) => p.name).sort();
    if (planNames.join(",") !== "6 Months,Hourly,Monthly") throw new Error(`pool plans=${planNames.join(",")}`);
    const monthly = swimming.plans.find((p) => p.name === "Monthly");

    refs = {
      resortId: resort.id,
      poolId: pool.id,
      gameService: poolTables[0],
      swimming,
      monthly,
    };
    return `resort=${resortServices.length} read-only services, pool=${poolTables.length} tables + ${planNames.length} plans`;
  });

  if (!refs) throw new Error("reference data unavailable");

  console.log("== Resort (read-only) ==");
  await step("resort QR menu renders view-only", async () => {
    const r = await req("GET", `/r/${RESORT_SLUG}/t/${RESORT_TABLE}`);
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    if (!/View-only menu|केवल हेर्ने मेनु/.test(r.text)) throw new Error("view-only notice missing");
  });

  await step("resort cannot start an ordering session", async () => {
    const r = await req("POST", `/api/customer/tables/${RESORT_TABLE}/session`, { json: {} });
    if (r.status !== 403) throw new Error(`expected 403 got ${r.status}`);
  });

  await step("resort booking page shows information-only services", async () => {
    const r = await req("GET", `/r/${RESORT_SLUG}/t/${RESORT_TABLE}/book`);
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    if (!/Information only|जानकारी मात्र/.test(r.text)) throw new Error("information-only notice missing");
  });

  await step("resort availability is read-only", async () => {
    const service = await prisma.bookableService.findFirst({
      where: { restaurantId: refs.resortId, type: "POOL" },
    });
    const r = await req("GET", "/api/customer/bookings/availability", {
      query: { slug: RESORT_SLUG, serviceId: service.id, date: DATE },
    });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    if (r.body?.readOnly !== true || (r.body?.slots ?? []).length !== 0) {
      throw new Error(`unexpected availability: ${JSON.stringify(r.body)}`);
    }
  });

  await step("resort booking creation is rejected", async () => {
    const service = await prisma.bookableService.findFirst({
      where: { restaurantId: refs.resortId, type: "POOL" },
    });
    const r = await req("POST", "/api/customer/bookings/public", {
      json: {
        slug: RESORT_SLUG,
        serviceId: service.id,
        bookingDate: DATE,
        startMinutes: 600,
        durationMinutes: 60,
        contactName: "E2E Resort",
        contactPhone: "9800000001",
        guests: 2,
      },
    });
    if (r.status !== 409) throw new Error(`expected 409 got ${r.status}: ${JSON.stringify(r.body)}`);
  });

  console.log("== Pool house (bookable) ==");
  await step("pool-house QR menu renders view-only", async () => {
    const r = await req("GET", `/r/${POOL_SLUG}/t/${POOL_TABLE}`);
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    if (!/View-only menu|केवल हेर्ने मेनु/.test(r.text)) throw new Error("view-only notice missing");
  });

  await step("pool-house cannot start an ordering session", async () => {
    const r = await req("POST", `/api/customer/tables/${POOL_TABLE}/session`, { json: {} });
    if (r.status !== 403) throw new Error(`expected 403 got ${r.status}`);
  });

  await step("hourly game table exposes slots", async () => {
    const r = await req("GET", "/api/customer/bookings/availability", {
      query: { slug: POOL_SLUG, serviceId: refs.gameService.id, date: DATE },
    });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    if (!Array.isArray(r.body?.slots) || r.body.slots.length === 0) throw new Error("no slots returned");
    refs.firstSlot = r.body.slots[0];
  });

  await step("book an hourly pool table", async () => {
    const r = await req("POST", "/api/customer/bookings/public", {
      json: {
        slug: POOL_SLUG,
        serviceId: refs.gameService.id,
        bookingDate: DATE,
        startMinutes: refs.firstSlot.startMinutes,
        durationMinutes: 60,
        contactName: "E2E Hourly",
        contactPhone: "9800000002",
        guests: 4,
      },
    });
    if (r.status !== 201) throw new Error(`expected 201 got ${r.status}: ${JSON.stringify(r.body)}`);
    createdBookingIds.push(r.body.id);
    const booking = await prisma.booking.findUnique({ where: { id: r.body.id } });
    if (booking.planName !== null) throw new Error(`unexpected plan ${booking.planName}`);
    if (Number(booking.amount) !== Number(refs.gameService.price)) {
      throw new Error(`amount=${booking.amount} expected=${refs.gameService.price}`);
    }
  });

  await step("book a monthly swimming membership", async () => {
    const r = await req("POST", "/api/customer/bookings/public", {
      json: {
        slug: POOL_SLUG,
        serviceId: refs.swimming.id,
        bookingDate: DATE,
        startMinutes: 360,
        durationMinutes: refs.monthly.durationMinutes,
        contactName: "E2E Member",
        contactPhone: "9800000003",
        guests: 1,
        planId: refs.monthly.id,
      },
    });
    if (r.status !== 201) throw new Error(`expected 201 got ${r.status}: ${JSON.stringify(r.body)}`);
    createdBookingIds.push(r.body.id);
    const booking = await prisma.booking.findUnique({ where: { id: r.body.id } });
    if (booking.planName !== "Monthly") throw new Error(`planName=${booking.planName}`);
    if (booking.durationMinutes !== 43200) throw new Error(`duration=${booking.durationMinutes}`);
    if (Number(booking.amount) !== 3000) throw new Error(`amount=${booking.amount}`);
  });

  await step("monthly membership does not block hourly game slots", async () => {
    const r = await req("GET", "/api/customer/bookings/availability", {
      query: { slug: POOL_SLUG, serviceId: refs.gameService.id, date: DATE },
    });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    if (!Array.isArray(r.body?.slots) || r.body.slots.length === 0) {
      throw new Error("monthly membership blocked hourly availability");
    }
  });

  await step("another service's plan cannot be used", async () => {
    const r = await req("POST", "/api/customer/bookings/public", {
      json: {
        slug: POOL_SLUG,
        serviceId: refs.gameService.id,
        bookingDate: DATE,
        startMinutes: 720,
        durationMinutes: 60,
        contactName: "E2E Mismatch",
        contactPhone: "9800000004",
        guests: 1,
        planId: refs.monthly.id,
      },
    });
    if (r.status !== 409) throw new Error(`expected 409 got ${r.status}: ${JSON.stringify(r.body)}`);
  });

  console.log("== Admin + super admin ==");
  await step("pool-house admin logs in", async () => {
    const r = await login(POOL_EMAIL, POOL_PASSWORD);
    if (r.session?.user?.email !== POOL_EMAIL) throw new Error("wrong admin session");
    poolJar = r.jar;
  });

  await step("admin bookings show plan and amount", async () => {
    const r = await req("GET", "/api/admin/bookings", { jar: poolJar, query: { date: DATE } });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    const monthly = (r.body ?? []).find((b) => b.planName === "Monthly");
    if (!monthly) throw new Error("monthly booking missing");
    if (Number(monthly.amount) !== 3000) throw new Error(`amount=${monthly.amount}`);
  });

  await step("admin service list includes pool plans", async () => {
    const r = await req("GET", "/api/admin/booking-services", { jar: poolJar });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    const swimming = (r.body ?? []).find((s) => s.id === refs.swimming.id);
    if (!swimming) throw new Error("swimming pool service missing");
    if ((swimming.plans ?? []).length !== 3) throw new Error(`plans=${swimming.plans?.length}`);
  });

  await step("super-admin plans include the new templates", async () => {
    const r = await login(SUPER_EMAIL, SUPER_PASSWORD);
    superJar = r.jar;
    const plansRes = await req("GET", "/api/super-admin/plans", { jar: superJar });
    if (plansRes.status !== 200) throw new Error(`expected 200 got ${plansRes.status}`);
    const ids = (plansRes.body ?? []).map((p) => p.id);
    for (const id of ["RESORT", "POOL_HOUSE"]) {
      if (!ids.includes(id)) throw new Error(`${id} plan missing`);
    }
    const pool = plansRes.body.find((p) => p.id === "POOL_HOUSE");
    const features = JSON.parse(pool.featureKeys);
    if (!features.includes("membership_plans")) throw new Error("membership_plans feature missing");
    if (features.includes("ordering")) throw new Error("pool house should not include ordering");
  });

  await step("admin can add, hide and delete a service plan", async () => {
    const planName = `Weekly ${Date.now().toString(36)}`;
    const created = await req("POST", `/api/admin/booking-services/${refs.gameService.id}/plans`, {
      jar: poolJar,
      json: { name: planName, durationMinutes: 10080, price: 1200 },
    });
    if (created.status !== 201) throw new Error(`create expected 201 got ${created.status}`);
    planCleanupId = created.body.id;

    const hidden = await req("PATCH", `/api/admin/booking-services/${refs.gameService.id}/plans/${created.body.id}`, {
      jar: poolJar,
      json: { isActive: false },
    });
    if (hidden.status !== 200 || hidden.body?.isActive !== false) {
      throw new Error(`hide failed: ${hidden.status} ${JSON.stringify(hidden.body)}`);
    }

    const removed = await req("DELETE", `/api/admin/booking-services/${refs.gameService.id}/plans/${created.body.id}`, {
      jar: poolJar,
    });
    if (removed.status !== 200) throw new Error(`delete expected 200 got ${removed.status}`);
    planCleanupId = null;
  });

  await step("super-admin can onboard a resort account", async () => {
    const email = `e2e-resort-${Date.now()}@example.com`;
    const created = await req("POST", "/api/super-admin/restaurants", {
      jar: superJar,
      json: {
        name: `E2E Resort ${Date.now()}`,
        ownerName: "E2E Owner",
        ownerEmail: email,
        tempPassword: "Owner123!",
        accountType: "RESORT",
        plan: "RESORT",
        tableCount: 5,
      },
    });
    if (created.status !== 201) throw new Error(`create expected 201 got ${created.status}: ${JSON.stringify(created.body)}`);
    cleanupRestaurantId = created.body.restaurant.id;
    cleanupOwnerEmail = email;

    const saved = await prisma.restaurant.findUnique({ where: { id: cleanupRestaurantId } });
    if (saved.accountType !== "RESORT") throw new Error(`accountType=${saved.accountType}`);
    if (saved.plan !== "RESORT") throw new Error(`plan=${saved.plan}`);
    if (!saved.bookingsEnabled) throw new Error("bookings should be enabled for the static catalogue");
  });

  await step("super-admin can convert it to a pool house", async () => {
    const updated = await req("PATCH", `/api/super-admin/restaurants/${cleanupRestaurantId}`, {
      jar: superJar,
      json: { accountType: "RESTAURANT", plan: "POOL_HOUSE", bookingsEnabled: true },
    });
    if (updated.status !== 200) throw new Error(`patch expected 200 got ${updated.status}: ${JSON.stringify(updated.body)}`);
    const saved = await prisma.restaurant.findUnique({ where: { id: cleanupRestaurantId } });
    if (saved.accountType !== "RESTAURANT") throw new Error(`accountType=${saved.accountType}`);
    if (saved.plan !== "POOL_HOUSE") throw new Error(`plan=${saved.plan}`);
  });
} finally {
  // Clean up only the rows this run created.
  if (createdBookingIds.length) {
    await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } }).catch(() => {});
  }
  if (planCleanupId) {
    await prisma.bookableServicePlan.delete({ where: { id: planCleanupId } }).catch(() => {});
  }
  if (cleanupRestaurantId) {
    await prisma.user.deleteMany({ where: { email: cleanupOwnerEmail } }).catch(() => {});
    await prisma.table.deleteMany({ where: { restaurantId: cleanupRestaurantId } }).catch(() => {});
    await prisma.restaurant.delete({ where: { id: cleanupRestaurantId } }).catch(() => {});
  }
  await prisma.$disconnect();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.error("Failed checks:", failed.map((r) => r.name).join(", "));
    process.exitCode = 1;
  }
}
