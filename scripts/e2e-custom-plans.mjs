// End-to-end checks for fully custom, Super Admin-created plans.
//
// Usage: node --env-file=.env scripts/e2e-custom-plans.mjs
// Requires a dev server on :3000 (or E2E_BASE_URL) and the seeded super admin.
//
// What it proves:
//   - no preset plans are required (BRONZE/SILVER/STAR/RESORT/POOL_HOUSE gone)
//   - a Super Admin can create and rename a plan with a custom name
//   - a restaurant can be onboarded onto that plan
//   - the plan's features really apply (no "ordering" => view-only menu)
//   - changing the plan applies live (switching to an all-features plan enables ordering)
//   - a plan cannot be deleted while a restaurant is using it
//   - a plan can be deleted once nothing uses it

import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { PrismaClient } = require("@prisma/client");

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const SUPER_EMAIL = process.env.E2E_SUPER_EMAIL ?? "admin@menusaas.com";
const SUPER_PASSWORD = process.env.E2E_SUPER_PASSWORD ?? "Admin123!";

const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });

const results = [];
const stamp = Date.now().toString(36).toUpperCase();
const OWNER_EMAIL = `e2e-plan-owner-${stamp.toLowerCase()}@example.com`;
const OWNER_PASSWORD = "Owner123!";
const VIEW_PLAN_NAME = `E2E View Only ${stamp}`;
const FULL_PLAN_NAME = `E2E Full Access ${stamp}`;
const RESTAURANT_NAME = `E2E Plan Restaurant ${stamp}`;

let planId = null;
let fullPlanId = null;
let restaurantId = null;
let slug = null;
let tableToken = null;
let cookieJarValue = null;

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
async function req(method, path, { jar, json } = {}) {
  const url = new URL(path, BASE);
  const headers = {
    Accept: "application/json",
    "x-forwarded-for": `e2e-plan-${++requestCounter}`,
  };
  if (jar && jar.size) headers.Cookie = jarCookie(jar);
  let body;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  }
  const res = await fetch(url, { method, headers, body, redirect: "manual" });
  storeCookies(jar ?? new Map(), res);
  const text = await res.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    /* HTML */
  }
  return { status: res.status, body: parsed, text };
}

async function login(email, password) {
  const jar = new Map();
  const csrf = await req("GET", "/api/auth/csrf", { jar });
  if (csrf.status !== 200) throw new Error(`csrf failed: ${csrf.status}`);

  const form = new URLSearchParams({
    email,
    password,
    csrfToken: csrf.body.csrfToken,
    callbackUrl: `${BASE}/super-admin`,
  });
  const res = await fetch(new URL("/api/auth/callback/credentials", BASE), {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: jarCookie(jar),
      "x-forwarded-for": "e2e-plan-auth",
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
    /* redirect */
  }
  const okJson = typeof body?.url === "string" && !String(body.url).includes("error=");
  const okRedirect = res.status >= 300 && res.status < 400 && !String(res.headers.get("location") ?? "").includes("error=");
  if (!okJson && !okRedirect) throw new Error(`credentials rejected (${res.status})`);
  return { jar, body };
}

try {
  console.log("== Super admin == ");
  let adminJar = null;
  await step("super admin can log in", async () => {
    const r = await login(SUPER_EMAIL, SUPER_PASSWORD);
    adminJar = r.jar;
    const session = await req("GET", "/api/auth/session", { jar: adminJar });
    if (session.body?.user?.role !== "SUPER_ADMIN") throw new Error("not a super admin session");
    return SUPER_EMAIL;
  });
  if (!adminJar) throw new Error("super admin login unavailable");
  cookieJarValue = adminJar;

  await step("preset plans are gone (no fixed plans required)", async () => {
    const r = await req("GET", "/api/super-admin/plans", { jar: adminJar });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    const ids = (r.body ?? []).map((p) => p.id);
    for (const preset of ["BRONZE", "SILVER", "STAR", "RESORT", "POOL_HOUSE"]) {
      if (ids.includes(preset)) throw new Error(`${preset} is still present`);
    }
    return `${ids.length} custom plan(s)`;
  });

  console.log("== Create / rename ==");
  await step("create a custom view-only plan", async () => {
    const r = await req("POST", "/api/super-admin/plans", {
      jar: adminJar,
      json: {
        name: VIEW_PLAN_NAME,
        description: "Menu + bookings, no ordering",
        priceMonthly: 1500,
        featureKeys: ["restaurant_profile", "digital_menu", "menu_management", "qr_tables", "bookings"],
        limitKeys: { qrTables: 5 },
      },
    });
    if (r.status !== 201) throw new Error(`expected 201 got ${r.status}: ${JSON.stringify(r.body)}`);
    planId = r.body.id;
    if (!planId.startsWith("E2E_VIEW_ONLY_")) throw new Error(`unexpected id ${planId}`);
    const features = JSON.parse(r.body.featureKeys);
    if (features.includes("ordering")) throw new Error("view-only plan must not include ordering");
    if (!features.includes("bookings")) throw new Error("view-only plan should include bookings");
    return planId;
  });

  await step("rename the plan (custom names are allowed)", async () => {
    const r = await req("PATCH", "/api/super-admin/plans", {
      jar: adminJar,
      json: { id: planId, name: `${VIEW_PLAN_NAME} Renamed` },
    });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}: ${JSON.stringify(r.body)}`);
    if (r.body.name !== `${VIEW_PLAN_NAME} Renamed`) throw new Error(`name=${r.body.name}`);
    return r.body.name;
  });

  await step("create an all-features plan", async () => {
    const r = await req("POST", "/api/super-admin/plans", {
      jar: adminJar,
      json: {
        name: FULL_PLAN_NAME,
        description: "Everything on",
        featureKeys: ["ALL_CURRENT_FEATURES"],
        limitKeys: { qrTables: 20 },
      },
    });
    if (r.status !== 201) throw new Error(`expected 201 got ${r.status}: ${JSON.stringify(r.body)}`);
    fullPlanId = r.body.id;
    if (!JSON.parse(r.body.featureKeys).includes("ALL_CURRENT_FEATURES")) {
      throw new Error("all-features marker missing");
    }
    return fullPlanId;
  });

  console.log("== Assign to a restaurant ==");
  await step("onboard a restaurant on the view-only plan", async () => {
    const r = await req("POST", "/api/super-admin/restaurants", {
      jar: adminJar,
      json: {
        name: RESTAURANT_NAME,
        ownerName: "E2E Plan Owner",
        ownerEmail: OWNER_EMAIL,
        tempPassword: OWNER_PASSWORD,
        plan: planId,
        tableCount: 3,
      },
    });
    if (r.status !== 201) throw new Error(`expected 201 got ${r.status}: ${JSON.stringify(r.body)}`);
    restaurantId = r.body.restaurant.id;
    slug = r.body.restaurant.slug;

    const saved = await prisma.restaurant.findUnique({ where: { id: restaurantId } });
    if (saved.plan !== planId) throw new Error(`plan=${saved.plan}`);
    if (!saved.bookingsEnabled) throw new Error("bookings should default to enabled");
    const table = await prisma.table.findFirst({ where: { restaurantId }, orderBy: { tableNumber: "asc" } });
    if (!table) throw new Error("no tables created");
    tableToken = table.qrToken;
    return `${slug} (${tableToken})`;
  });

  console.log("== The plan's features really apply ==");
  await step("view-only plan renders a view-only menu", async () => {
    const r = await req("GET", `/r/${slug}/t/${tableToken}`);
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}`);
    if (!/View-only menu|केवल हेर्ने मेनु/.test(r.text)) throw new Error("view-only notice missing");
  });

  await step("view-only plan blocks starting an ordering session", async () => {
    const r = await req("POST", `/api/customer/tables/${tableToken}/session`, { json: {} });
    if (r.status !== 403) throw new Error(`expected 403 got ${r.status}`);
  });

  await step("an unknown plan cannot be assigned", async () => {
    const r = await req("PATCH", `/api/super-admin/restaurants/${restaurantId}`, {
      jar: adminJar,
      json: { plan: "DOES_NOT_EXIST" },
    });
    if (r.status !== 400) throw new Error(`expected 400 got ${r.status}: ${JSON.stringify(r.body)}`);
  });

  console.log("== Change live / delete guards ==");
  await step("switching to the all-features plan enables ordering", async () => {
    const updated = await req("PATCH", `/api/super-admin/restaurants/${restaurantId}`, {
      jar: adminJar,
      json: { plan: fullPlanId },
    });
    if (updated.status !== 200) throw new Error(`patch expected 200 got ${updated.status}: ${JSON.stringify(updated.body)}`);

    const saved = await prisma.restaurant.findUnique({ where: { id: restaurantId } });
    if (saved.plan !== fullPlanId) throw new Error(`plan=${saved.plan}`);

    const page = await req("GET", `/r/${slug}/t/${tableToken}`);
    if (page.status !== 200) throw new Error(`menu expected 200 got ${page.status}`);
    if (/View-only menu|केवल हेर्ने मेनु/.test(page.text)) throw new Error("menu is still view-only");
  });

  await step("plan in use cannot be deleted", async () => {
    const r = await req("DELETE", `/api/super-admin/plans?id=${encodeURIComponent(fullPlanId)}`, { jar: adminJar });
    if (r.status !== 409) throw new Error(`expected 409 got ${r.status}: ${JSON.stringify(r.body)}`);
    if (!/still used by/i.test(String(r.body?.error))) throw new Error(`unhelpful message: ${r.body?.error}`);
  });

  await step("unused plan can be deleted", async () => {
    const r = await req("DELETE", `/api/super-admin/plans?id=${encodeURIComponent(planId)}`, { jar: adminJar });
    if (r.status !== 200) throw new Error(`expected 200 got ${r.status}: ${JSON.stringify(r.body)}`);
    const gone = await prisma.plan.findUnique({ where: { id: planId } });
    if (gone) throw new Error("plan row still exists");
    planId = null;
    return "deleted";
  });
} finally {
  // Clean up everything this run created.
  if (restaurantId) {
    await prisma.booking.deleteMany({ where: { restaurantId } }).catch(() => {});
    // Restaurant delete cascades to tables, services, users, menu and sessions.
    await prisma.restaurant.delete({ where: { id: restaurantId } }).catch(() => {});
  }
  if (fullPlanId) await prisma.plan.delete({ where: { id: fullPlanId } }).catch(() => {});
  if (planId) await prisma.plan.delete({ where: { id: planId } }).catch(() => {});
  await prisma.$disconnect();

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) {
    console.error("Failed checks:", failed.map((r) => r.name).join(", "));
    process.exitCode = 1;
  }
}
