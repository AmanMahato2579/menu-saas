import { prisma } from "@/lib/prisma";
import { Prisma, OrderStatus, OrderItemStatus, BookingStatus } from "@prisma/client";
import { businessDateOf } from "@/lib/business-date";
import { createNotification } from "@/lib/notifications";
import { minutesToLabel } from "@/lib/booking-time";
import { getEffectiveAccess, isBookingOnlyMode } from "@/lib/plans";
import {
  newOrderMessage,
  newOrderTitle,
  newTableSessionMessage,
  newTableSessionTitle,
  newBookingMessage,
  newBookingTitle,
} from "@/lib/i18n";

// Completed/Rejected order history is retained for exactly 24 hours.
// Retention is anchored to statusChangedAt (the moment the order reached its
// final COMPLETED / REJECTED status) rather than createdAt, so the window
// starts from the status change, as required.
export const ORDER_HISTORY_RETENTION_HOURS = 24;

function retentionCutoff(): Date {
  return new Date(Date.now() - ORDER_HISTORY_RETENTION_HOURS * 60 * 60 * 1000);
}

/** Round a Prisma Decimal to 2 decimal places (HALF_UP) for storage/display. */
function roundMoney(value: Prisma.Decimal): Prisma.Decimal {
  return value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

/** Round a JS number to 2 decimal places for display. */
function roundMoneyNumber(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** Client type that works with both the shared prisma instance and an interactive transaction. */
type DbClient = Prisma.TransactionClient | typeof prisma;

// "Today" for admin analytics and the notifications inbox is the current
// calendar day in Nepal (UTC+05:45, no DST). Resolved via the Intl API so the
// boundary is identical on every host regardless of the server's timezone.
const RESTAURANT_TIMEZONE_OFFSET_MS = (5 * 60 + 45) * 60 * 1000; // Asia/Kathmandu
const KATHMANDU_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kathmandu",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function startOfBusinessDay(): Date {
  const [year, month, day] = KATHMANDU_DATE_FORMATTER
    .format(new Date())
    .split("-")
    .map(Number);
  return new Date(Date.UTC(year, month - 1, day) - RESTAURANT_TIMEZONE_OFFSET_MS);
}

/** Calendar day (YYYY-MM-DD) in the restaurant timezone. */
export function todayInRestaurantTz(date = new Date()): string {
  return KATHMANDU_DATE_FORMATTER.format(date);
}

// ─── Restaurant queries ───────────────────────────────────────────────────────

export async function getRestaurantBySlug(slug: string) {
  return prisma.restaurant.findUnique({
    where: { slug },
  });
}

export async function getRestaurantById(id: string) {
  return prisma.restaurant.findUnique({
    where: { id },
  });
}

// ─── Table queries ────────────────────────────────────────────────────────────

export async function getTableByToken(qrToken: string) {
  return prisma.table.findUnique({
    where: { qrToken },
    include: { restaurant: true },
  });
}

export async function getActiveSession(tableId: string, restaurantId: string) {
  return prisma.tableSession.findFirst({
    where: { tableId, restaurantId, status: "ACTIVE" },
    orderBy: { startedAt: "desc" },
  });
}

/** A session is deliberately created only after the guest presses Start. */
export async function startTableSession(tableId: string, restaurantId: string, customerName?: string) {
  // Serialise concurrent "Start ordering" taps for the same table. Without the
  // row lock two devices scanning the same QR at the same moment could create
  // duplicate ACTIVE sessions (there is no partial unique index for this).
  const { session, created } = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "Table"
      WHERE id = ${tableId} AND "restaurantId" = ${restaurantId}
      FOR UPDATE`;

    const existing = await tx.tableSession.findFirst({
      where: { tableId, restaurantId, status: "ACTIVE" },
      orderBy: { startedAt: "desc" },
    });
    if (existing) return { session: existing, created: false };

    const created = await tx.tableSession.create({
      data: { tableId, restaurantId, status: "ACTIVE", customerName: customerName?.trim() || null },
    });
    return { session: created, created: true };
  });

  if (!created) return session;

  // Notify the restaurant admin that a customer scanned the QR code.
  const table = await prisma.table.findUnique({
    where: { id: tableId },
    select: { tableNumber: true, restaurant: { select: { language: true } } },
  });
  const lang = table?.restaurant?.language ?? "EN";
  await createNotification({
    restaurantId,
    type: "NEW_TABLE_SESSION",
    title: newTableSessionTitle(lang),
    message: newTableSessionMessage(lang, session.customerName, table?.tableNumber),
    link: "/admin/tables",
  });

  return session;
}

/** Waiter-opened session (walk-in / verbal order). No customer-arrival alert. */
export async function ensureTableSession(tableId: string, restaurantId: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "Table"
      WHERE id = ${tableId} AND "restaurantId" = ${restaurantId}
      FOR UPDATE`;
    const existing = await tx.tableSession.findFirst({
      where: { tableId, restaurantId, status: "ACTIVE" },
      orderBy: { startedAt: "desc" },
    });
    if (existing) return existing;
    return tx.tableSession.create({
      data: { tableId, restaurantId, status: "ACTIVE" },
    });
  });
}

// ─── Menu queries ─────────────────────────────────────────────────────────────

export async function getPublicMenu(restaurantId: string) {
  return prisma.category.findMany({
    where: { restaurantId, isActive: true },
    orderBy: { createdAt: "asc" },
    include: {
      menuItems: {
        where: { restaurantId, isAvailable: true, isDraft: false },
        orderBy: { createdAt: "asc" },
        include: { variants: { where: { isAvailable: true }, orderBy: { createdAt: "asc" } } },
      },
    },
  });
}

// ─── Order queries ────────────────────────────────────────────────────────────

export async function getNextOrderNumber(restaurantId: string, client: DbClient = prisma): Promise<number> {
  // Upserted increment on one locked row = atomic issuance, and because it runs
  // inside the order's transaction, a rolled-back order returns its number.
  const seq = await client.orderSequence.upsert({
    where: { restaurantId },
    update: { lastNumber: { increment: 1 } },
    create: { restaurantId, lastNumber: 1001 },
  });
  return seq.lastNumber;
}

export interface NewOrderInputItem {
  menuItemId: string;
  variantId?: string | null;
  quantity: number;
  isSpicy?: boolean;
  note?: string;
}

export interface CreateOrderInput {
  restaurantId: string;
  tableSessionId: string;
  customerToken: string;
  items: NewOrderInputItem[];
  clientRequestId?: string | null;
}

class PriceOnRequestError extends Error {
  readonly code = "PRICE_ON_REQUEST";

  constructor() {
    super("This listing requires a price enquiry and cannot be ordered online.");
  }
}

/**
 * Resolve menu items/variants (tenant-safe), apply server-side pricing and
 * build OrderItem create rows. Shared by the customer and waiter order paths so
 * both always derive prices from the exact same menu catalogue.
 */
async function buildOrderItems(restaurantId: string, items: NewOrderInputItem[], client: DbClient = prisma) {
  const menuItemIds = [...new Set(items.map((i) => i.menuItemId))];
  const menuItems = await client.menuItem.findMany({
    where: {
      id: { in: menuItemIds },
      restaurantId, // tenant isolation
      isAvailable: true,
      isDraft: false,
    },
  });

  if (!menuItems.length || menuItems.length !== menuItemIds.length) {
    throw new Error("One or more items are unavailable or invalid.");
  }

  const menuItemMap = new Map(menuItems.map((m) => [m.id, m]));
  const variantIds = items.flatMap((item) => (item.variantId ? [item.variantId] : []));
  const variants = variantIds.length
    ? await client.menuItemVariant.findMany({
        where: { id: { in: variantIds }, isAvailable: true },
      })
    : [];
  const variantMap = new Map(variants.map((variant) => [variant.id, variant]));

  const builds = items.map((item) => {
    const menuItem = menuItemMap.get(item.menuItemId);
    if (!menuItem) throw new Error("One or more items are unavailable or invalid.");
    if (menuItem.priceOnRequest) {
      throw new PriceOnRequestError();
    }
    const variant = item.variantId ? variantMap.get(item.variantId) : undefined;
    if (item.variantId && (!variant || variant.menuItemId !== menuItem.id)) {
      throw new Error("One or more item variants are unavailable or invalid.");
    }
    const basePrice = variant?.price ?? menuItem.price;
    const discountMultiplier = new Prisma.Decimal(100 - menuItem.discountPercent).div(100);
    const unitPrice = roundMoney(basePrice.mul(discountMultiplier));
    const subtotal = roundMoney(unitPrice.mul(item.quantity));
    return {
      menuItem: { requiresPreparation: menuItem.requiresPreparation },
      data: {
        menuItemId: item.menuItemId,
        menuItemName: menuItem.name,
        menuItemVariantId: variant?.id ?? null,
        variantName: variant?.name ?? null,
        quantity: item.quantity,
        unitPrice,
        subtotal,
        isSpicy: item.isSpicy && menuItem.hasSpicyOption,
        note: item.note,
      },
    };
  });

  const subtotalSum = roundMoney(
    builds.reduce((sum, b) => sum.add(b.data.subtotal), new Prisma.Decimal(0))
  );
  return { builds, subtotalSum };
}

/**
 * Session-aware tax + service charge. Both are only applied when the
 * restaurant enabled them AND the customer session asked for them (the waiter
 * toggles applyTax / applyServiceCharge per session).
 */
async function computeTaxCharges(
  subtotal: Prisma.Decimal,
  restaurantId: string,
  session: { applyTax: boolean; applyServiceCharge: boolean },
  client: DbClient = prisma
) {
  const restaurant = await client.restaurant.findUnique({
    where: { id: restaurantId },
    select: { isTaxEnabled: true, taxRate: true, isServiceChargeEnabled: true, serviceChargeRate: true },
  });
  const taxAmount =
    restaurant?.isTaxEnabled && session.applyTax && restaurant.taxRate
      ? roundMoney(subtotal.mul(restaurant.taxRate).div(100))
      : new Prisma.Decimal(0);
  const serviceChargeAmount =
    restaurant?.isServiceChargeEnabled && session.applyServiceCharge && restaurant.serviceChargeRate
      ? roundMoney(subtotal.mul(restaurant.serviceChargeRate).div(100))
      : new Prisma.Decimal(0);
  return { taxAmount, serviceChargeAmount };
}

export async function createOrder(input: CreateOrderInput) {
  const { restaurantId, tableSessionId, customerToken, items, clientRequestId } = input;

  // One transaction, one serialised order: the session row is locked
  // (SELECT FOR UPDATE) so a concurrently-closing session can never swallow a
  // fresh order, and the issued order number is rolled back on failure.
  const order = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "TableSession"
      WHERE id = ${tableSessionId} AND "restaurantId" = ${restaurantId}
      FOR UPDATE`;

    const session = await tx.tableSession.findFirst({
      where: { id: tableSessionId, restaurantId, status: "ACTIVE" },
      select: {
        id: true,
        tableId: true,
        applyTax: true,
        applyServiceCharge: true,
        table: { select: { tableNumber: true } },
      },
    });
    if (!session) throw new Error("Invalid or expired session.");

    const { builds, subtotalSum } = await buildOrderItems(restaurantId, items, tx);
    const { taxAmount, serviceChargeAmount } = await computeTaxCharges(subtotalSum, restaurantId, session, tx);
    const total = roundMoney(subtotalSum.add(taxAmount).add(serviceChargeAmount));
    const orderNumber = await getNextOrderNumber(restaurantId, tx);

    return tx.order.create({
      data: {
        orderNumber,
        restaurantId,
        tableSessionId,
        tableId: session.tableId,
        tableNumber: session.table.tableNumber,
        customerToken,
        source: "CUSTOMER",
        clientRequestId: clientRequestId?.trim() || null,
        subtotal: subtotalSum,
        taxAmount,
        serviceChargeAmount,
        total,
        orderItems: {
          create: builds.map((b) => b.data),
        },
      },
      include: {
        orderItems: true,
        tableSession: { include: { table: true } },
      },
    });
  });

  const tableNumber = order.tableSession?.table?.tableNumber;
  const itemSummary = order.orderItems
    .map((i) => `${i.menuItemName} ×${i.quantity}`)
    .join(", ");
  const lang = (await prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { language: true } }))?.language ?? "EN";
  await createNotification({
    restaurantId,
    type: "NEW_ORDER",
    title: newOrderTitle(lang, order.orderNumber),
    message: newOrderMessage(lang, { orderNumber: order.orderNumber, tableNumber, itemSummary }),
    link: `/admin/orders?sessionId=${tableSessionId}&orderId=${order.id}`,
  });

  return order;
}

interface WaiterOrderInput {
  restaurantId: string;
  tableId: string;
  items: NewOrderInputItem[];
}

/**
 * Waiter/owner verbal order. Joins the table's active session (opening one if
 * the table is sitting empty) and creates an immediately-actionable order:
 * items that need preparation start as NEW, instant-service items are marked
 * SERVED right away. The waiter never has to accept their own order.
 */
export async function createWaiterOrder(input: WaiterOrderInput) {
  const { restaurantId, tableId, items } = input;

  // Per-table serialisation + a single transaction: concurrent waiter orders on
  // the same table share one active session, and an order can never land in a
  // session that is closing at the same moment.
  const order = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "Table"
      WHERE id = ${tableId} AND "restaurantId" = ${restaurantId} AND "isActive" = true
      FOR UPDATE`;

    const table = await tx.table.findFirst({
      where: { id: tableId, restaurantId, isActive: true },
    });
    if (!table) throw new Error("Table not found.");

    const existingSession = await tx.tableSession.findFirst({
      where: { tableId, restaurantId, status: "ACTIVE" },
      select: { id: true, applyTax: true, applyServiceCharge: true },
    });
    const session =
      existingSession ??
      (await tx.tableSession.create({
        data: { tableId, restaurantId, customerName: null },
        select: { id: true, applyTax: true, applyServiceCharge: true },
      }));

    const { builds, subtotalSum } = await buildOrderItems(restaurantId, items, tx);
    const { taxAmount, serviceChargeAmount } = await computeTaxCharges(subtotalSum, restaurantId, session, tx);
    const total = roundMoney(subtotalSum.add(taxAmount).add(serviceChargeAmount));
    const orderNumber = await getNextOrderNumber(restaurantId, tx);

    return tx.order.create({
      data: {
        orderNumber,
        restaurantId,
        tableSessionId: session.id,
        tableId: table.id,
        tableNumber: table.tableNumber,
        customerToken: "waiter",
        source: "WAITER",
        status: "ACCEPTED",
        subtotal: subtotalSum,
        taxAmount,
        serviceChargeAmount,
        total,
        orderItems: {
          create: builds.map((b) => {
            const instant = !b.menuItem.requiresPreparation;
            return {
              ...b.data,
              status: instant ? "SERVED" : "NEW",
              servedQuantity: instant ? b.data.quantity : 0,
            };
          }),
        },
      },
      include: {
        orderItems: true,
        tableSession: { include: { table: true } },
      },
    });
  });

  return order;
}

export async function getOrdersBySession(tableSessionId: string, restaurantId: string) {
  return prisma.order.findMany({
    where: { tableSessionId, restaurantId },
    include: { orderItems: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function getOrdersByCustomerToken(customerToken: string, restaurantId: string) {
  return prisma.order.findMany({
    where: { customerToken, restaurantId },
    include: {
      orderItems: true,
      tableSession: { include: { table: true } },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function updateOrderStatus(
  orderId: string,
  restaurantId: string,
  status: OrderStatus
) {
  return prisma.order.update({
    where: { id: orderId, restaurantId }, // ensures tenant isolation
    data: { status, statusChangedAt: new Date() },
  });
}

// ─── Per-item status & quantity ───────────────────────────────────────────────

const ORDER_ITEM_WITH_CONTEXT = {
  include: {
    menuItem: { select: { requiresPreparation: true } },
    order: {
      select: {
        id: true,
        status: true,
        source: true,
        restaurantId: true,
        tableSession: { select: { id: true, status: true } },
      },
    },
  },
} as const;

async function findOrderItem(itemId: string, restaurantId: string) {
  return prisma.orderItem.findFirst({
    where: { id: itemId, order: { restaurantId } },
    ...ORDER_ITEM_WITH_CONTEXT,
  });
}

/**
 * Apply the operational item lifecycle. NEW → PREPARING → SERVED with
 * cancellation support. Instant-service items (requiresPreparation=false) can
 * jump NEW → SERVED. SERVED and CANCELLED items are terminal.
 */
export async function setOrderItemStatus(
  itemId: string,
  restaurantId: string,
  status: OrderItemStatus,
  reason?: string
) {
  const item = await findOrderItem(itemId, restaurantId);
  if (!item) throw Object.assign(new Error("Item not found"), { code: "NOT_FOUND" });

  if (status === item.status) return item;

  if (item.status === "SERVED" || item.status === "CANCELLED") {
    throw Object.assign(new Error("This item cannot be changed anymore."), { code: "TERMINAL" });
  }

  // A customer-submitted order must first be accepted by staff before it can
  // start cooking (waiter orders are created ACCEPTED so this never blocks
  // them). Cancelling an item is always allowed — even before acceptance.
  if (item.order.status === "PENDING" && status !== "CANCELLED") {
    throw Object.assign(new Error("Accept the order first."), { code: "PENDING_ORDER" });
  }

  const terminal = item.status;
  const isInstant = !item.menuItem.requiresPreparation;
  const allowed =
    terminal === "NEW" &&
    (status === "PREPARING" || status === "CANCELLED" || (status === "SERVED" && isInstant));
  const preparingToServed = terminal === "PREPARING" && status === "SERVED";
  const preparingToCancelled = terminal === "PREPARING" && status === "CANCELLED";

  if (!allowed && !preparingToServed && !preparingToCancelled) {
    throw Object.assign(new Error("Invalid status change."), { code: "INVALID_TRANSITION" });
  }

  const data: Prisma.OrderItemUpdateInput =
    status === "SERVED"
      ? { status, servedQuantity: item.quantity }
      : { status, cancelledReason: reason?.trim() || null };

  const updated = await prisma.orderItem.update({ where: { id: itemId }, data });
  await recomputeOrderTotals(item.order.id, restaurantId);
  return updated;
}

/**
 * Serve one more portion of an item (partial serving). Instant items jump to
 * fully SERVED on the first serve. The database remains the source of truth
 * via servedQuantity.
 */
export async function serveOrderItem(itemId: string, restaurantId: string, increment = 1) {
  const item = await findOrderItem(itemId, restaurantId);
  if (!item) throw Object.assign(new Error("Item not found"), { code: "NOT_FOUND" });

  if (item.status === "SERVED") return item;
  if (item.status === "CANCELLED") {
    throw Object.assign(new Error("This item is cancelled."), { code: "TERMINAL" });
  }
  if (item.order.status === "PENDING") {
    throw Object.assign(new Error("Accept the order first."), { code: "PENDING_ORDER" });
  }

  const isInstant = !item.menuItem.requiresPreparation;
  if (isInstant) {
    const updated = await prisma.orderItem.update({
      where: { id: itemId },
      data: { status: "SERVED", servedQuantity: item.quantity },
    });
    return updated;
  }

  const servedQuantity = Math.min(item.servedQuantity + Math.max(1, increment), item.quantity);
  const fullyServed = servedQuantity >= item.quantity;
  const updated = await prisma.orderItem.update({
    where: { id: itemId },
    data: {
      servedQuantity,
      status: fullyServed ? "SERVED" : item.status === "NEW" ? "PREPARING" : item.status,
    },
  });
  return updated;
}

/**
 * Change quantity of an item before it is fully served. NEW items can be
 * increased or reduced; PREPARING items may only be reduced (still cookable).
 * A reduction cannot go below what has already been served (there must always
 * be at least one portion left owed to the customer — removing the last
 * portion is done via Cancel).
 */
export async function setOrderItemQuantity(itemId: string, restaurantId: string, quantity: number) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw Object.assign(new Error("Quantity must be at least 1."), { code: "INVALID_QUANTITY" });
  }

  const item = await findOrderItem(itemId, restaurantId);
  if (!item) throw Object.assign(new Error("Item not found"), { code: "NOT_FOUND" });

  if (item.status === "SERVED" || item.status === "CANCELLED") {
    throw Object.assign(new Error("This item has already been served or removed."), { code: "TERMINAL" });
  }

  const portion = Math.min(item.servedQuantity || 0, item.quantity);
  const minQuantity = Math.min(Math.max(portion + 1, 1), item.quantity);

  if (quantity < minQuantity) {
    throw Object.assign(
      new Error(
        `Quantity cannot be reduced below ${minQuantity} — remove the item instead.`
      ),
      { code: "INVALID_QUANTITY" }
    );
  }

  // Once preparation starts you cannot add to an item; create a new line instead.
  if (item.status === "PREPARING" && quantity > item.quantity) {
    throw Object.assign(
      new Error("This item is already being prepared — add a new item instead."),
      { code: "NOT_EDITABLE" }
    );
  }

  const unitPrice = new Prisma.Decimal(item.unitPrice);
  const updated = await prisma.orderItem.update({
    where: { id: itemId },
    data: { quantity, subtotal: roundMoney(unitPrice.mul(quantity)) },
  });
  await recomputeOrderTotals(item.order.id, restaurantId);
  return updated;
}

/** Recompute an order's stored totals from its live (non-cancelled) items. */
async function recomputeOrderTotals(orderId: string, restaurantId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, restaurantId },
    include: { orderItems: true, tableSession: { select: { applyTax: true, applyServiceCharge: true } } },
  });
  if (!order) return;

  const subtotal = roundMoney(
    order.orderItems
      .filter((i) => i.status !== "CANCELLED")
      .reduce((sum, i) => sum.add(roundMoney(new Prisma.Decimal(i.subtotal))), new Prisma.Decimal(0))
  );

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { isTaxEnabled: true, taxRate: true, isServiceChargeEnabled: true, serviceChargeRate: true },
  });
  const taxAmount =
    restaurant?.isTaxEnabled && order.tableSession.applyTax && restaurant.taxRate
      ? roundMoney(subtotal.mul(restaurant.taxRate).div(100))
      : new Prisma.Decimal(0);
  const serviceChargeAmount =
    restaurant?.isServiceChargeEnabled && order.tableSession.applyServiceCharge && restaurant.serviceChargeRate
      ? roundMoney(subtotal.mul(restaurant.serviceChargeRate).div(100))
      : new Prisma.Decimal(0);
  const total = roundMoney(subtotal.add(taxAmount).add(serviceChargeAmount));

  await prisma.order.update({
    where: { id: orderId },
    data: { subtotal, taxAmount, serviceChargeAmount, total },
  });
}

// ─── Session overview & billing ───────────────────────────────────────────────

/** Single active table session with its orders + full per-item status. */
export async function getSessionOverview(tableSessionId: string, restaurantId: string) {
  return prisma.tableSession.findFirst({
    where: { id: tableSessionId, restaurantId },
    include: {
      table: true,
      transfers: {
        orderBy: { createdAt: "asc" },
        include: {
          fromTable: { select: { tableNumber: true } },
          toTable: { select: { tableNumber: true } },
        },
      },
      orders: {
        orderBy: { createdAt: "asc" },
        where: { status: { not: "REJECTED" } },
        include: { orderItems: { orderBy: { createdAt: "asc" }, include: { menuItem: { select: { requiresPreparation: true } } } } },
      },
    },
  });
}

/** All operational sessions for a restaurant (active + recently closed). */
export async function getAdminSessionOverview(restaurantId: string) {
  return prisma.tableSession.findMany({
    where: {
      restaurantId,
      OR: [
        { status: "ACTIVE" },
        {
          status: { not: "ACTIVE" },
          orders: { some: { statusChangedAt: { gte: retentionCutoff() } } },
        },
      ],
    },
    include: {
      table: true,
      orders: {
        orderBy: { createdAt: "asc" },
        where: { status: { not: "REJECTED" } },
        include: { orderItems: { orderBy: { createdAt: "asc" }, include: { menuItem: { select: { requiresPreparation: true } } } } },
      },
    },
    orderBy: { startedAt: "desc" },
    // Bound the payload: the 24h window plus ACTIVE sessions is small in
    // practice, but a runaway table must never return thousands of rows.
    take: 300,
  });
}

/**
 * Item-based session bill. Totals are computed from every NON-CANCELLED order
 * item in the session (served OR still preparing) — serving never removes an
 * item from the financial total unless the item was cancelled.
 */
export async function getSessionBill(tableSessionId: string, restaurantId: string) {
  const orders = await prisma.order.findMany({
    where: {
      tableSessionId,
      restaurantId,
      status: { notIn: ["REJECTED"] },
    },
    include: { orderItems: { orderBy: { createdAt: "asc" }, include: { menuItem: { select: { requiresPreparation: true } } } } },
    orderBy: { createdAt: "asc" },
  });

  const subtotal = orders.reduce(
    (sum, order) =>
      sum +
      order.orderItems
        .filter((i) => i.status !== "CANCELLED")
        .reduce((s, i) => s + roundMoneyNumber(Number(i.subtotal)), 0),
    0
  );
  const roundedSubtotal = roundMoneyNumber(subtotal);

  const [restaurant, tableSession] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { isTaxEnabled: true, taxRate: true, isServiceChargeEnabled: true, serviceChargeRate: true },
    }),
    prisma.tableSession.findFirst({
      where: { id: tableSessionId, restaurantId },
      select: { applyTax: true, applyServiceCharge: true },
    }),
  ]);
  const taxAmount = roundMoneyNumber(
    restaurant?.isTaxEnabled && tableSession?.applyTax ? (roundedSubtotal * Number(restaurant.taxRate)) / 100 : 0
  );
  const serviceChargeAmount = roundMoneyNumber(
    restaurant?.isServiceChargeEnabled && tableSession?.applyServiceCharge
      ? (roundedSubtotal * Number(restaurant.serviceChargeRate)) / 100
      : 0
  );
  return { orders, subtotal: roundedSubtotal, taxAmount, serviceChargeAmount, total: roundMoneyNumber(roundedSubtotal + taxAmount + serviceChargeAmount) };
}

/**
 * Close one table session and write its payment to the revenue ledger.
 *
 * The bill is snapshotted before orders are auto-completed, and the payment is
 * upserted so repeating a checkout cannot double-count revenue.
 */
export async function closeSessionWithPayment(sessionId: string, restaurantId: string) {
  const existing = await prisma.tableSession.findFirst({
    where: { id: sessionId, restaurantId },
    select: { id: true, status: true, closedAt: true },
  });
  if (!existing) return { ok: false as const, error: "Session not found" };

  const bill = await getSessionBill(sessionId, restaurantId);
  const closedAt = existing.closedAt ?? new Date();

  await prisma.$transaction(async (tx) => {
    await tx.tableSession.update({
      where: { id: sessionId },
      data: { status: "CLOSED", closedAt },
    });

    // Automatically mark any remaining running orders in this session as COMPLETED.
    await tx.order.updateMany({
      where: {
        tableSessionId: sessionId,
        status: { notIn: ["COMPLETED", "REJECTED"] },
      },
      data: { status: "COMPLETED", statusChangedAt: closedAt },
    });

    if (bill.total > 0) {
      await tx.payment.upsert({
        where: { tableSessionId: sessionId },
        update: {},
        create: {
          restaurantId,
          type: "ORDER",
          tableSessionId: sessionId,
          amount: bill.total,
          paidAt: closedAt,
          businessDate: businessDateOf(closedAt),
        },
      });
    }
  });

  return { ok: true as const, total: bill.total };
}

/** Close every active session on a table, recording one payment per session. */
export async function closeTableSessionsWithPayment(tableId: string, restaurantId: string) {
  const activeSessions = await prisma.tableSession.findMany({
    where: { tableId, restaurantId, status: "ACTIVE" },
    select: { id: true },
  });

  let total = 0;
  for (const session of activeSessions) {
    const result = await closeSessionWithPayment(session.id, restaurantId);
    if (result.ok) total += result.total;
  }
  return { closed: activeSessions.length, total: roundMoneyNumber(total) };
}

// ─── Admin queries ────────────────────────────────────────────────────────────

/** Server-side physical cleanup of expired history rows (COMPLETED/REJECTED). */
export async function cleanupExpiredOrderHistory(restaurantId?: string) {
  const cutoff = retentionCutoff();
  const where: Prisma.OrderWhereInput = {
    statusChangedAt: { lt: cutoff },
    status: { in: ["COMPLETED", "REJECTED"] },
  };
  if (restaurantId) where.restaurantId = restaurantId;

  // TableSession is intentionally NOT auto-deleted here: closing a session is
  // an explicit, money-related action. Only the completed/rejected orders that
  // have passed their retention are removed, keeping active sessions intact.
  const result = await prisma.order.deleteMany({ where });
  return result.count;
}

export async function getDashboardStats(restaurantId: string) {
  const today = startOfBusinessDay();

  const [todayOrders, pendingCount, preparingItems, activeTables, totalTables, todaySessions] = await Promise.all([
    prisma.order.count({
      where: { restaurantId, createdAt: { gte: today } },
    }),
    prisma.order.count({
      where: { restaurantId, status: "PENDING", tableSession: { status: "ACTIVE" } },
    }),
    prisma.orderItem.count({
      where: {
        status: "PREPARING",
        order: {
          restaurantId,
          status: { in: ["ACCEPTED", "PREPARING", "READY"] },
          tableSession: { status: "ACTIVE" },
        },
      },
    }),
    prisma.tableSession.count({ where: { restaurantId, status: "ACTIVE" } }),
    prisma.table.count({ where: { restaurantId, isActive: true } }),
    prisma.tableSession.count({
      where: { restaurantId, startedAt: { gte: today } },
    }),
  ]);

  const itemsToday = await prisma.orderItem.findMany({
    where: {
      createdAt: { gte: today },
      order: { restaurantId, status: { notIn: ["REJECTED"] } },
    },
    select: { status: true, subtotal: true },
  });

  const servedToday = itemsToday.filter((i) => i.status === "SERVED").length;
  const itemSalesToday = itemsToday
    .filter((i) => i.status !== "CANCELLED")
    .reduce((sum, i) => sum + Number(i.subtotal), 0);

  // Booking payments are collected separately from table orders (rooms, pool,
  // memberships). Completed/paid bookings count towards today's revenue too.
  const bookingPaymentsToday = await prisma.payment.aggregate({
    where: { restaurantId, type: "BOOKING", paidAt: { gte: today } },
    _sum: { amount: true },
  });
  const bookingSalesToday = Number(bookingPaymentsToday._sum.amount ?? 0);
  const todaySales = itemSalesToday + bookingSalesToday;

  return {
    todayOrders,
    pendingCount,
    preparingItems,
    servedToday,
    activeTables,
    totalTables,
    todaySessions,
    todaySales,
    // Real revenue split for the dashboard's two-segment bar.
    itemSalesToday,
    bookingSalesToday,
  };
}

// ─── Booking queries ──────────────────────────────────────────────────────────

export interface BookableSlot {
  startMinutes: number;
  endMinutes: number;
  startLabel: string;
  endLabel: string;
}

function dateToUtcMinutes(bookingDate: string, minutes: number): number {
  const [year, month, day] = bookingDate.split("-").map(Number);
  return Date.UTC(year, month - 1, day) + minutes * 60_000;
}

/** Active services visible on the customer app (bookable + info-only). */
export async function getBookableServices(restaurantId: string) {
  return prisma.bookableService.findMany({
    where: { restaurantId, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      plans: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  });
}

/** Full service list for admin management (inactive included). */
export async function getAdminBookableServices(restaurantId: string) {
  return prisma.bookableService.findMany({
    where: { restaurantId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: {
      plans: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      _count: { select: { bookings: true } },
    },
  });
}

export async function getBookableServiceById(serviceId: string, restaurantId: string) {
  return prisma.bookableService.findFirst({
    where: { id: serviceId, restaurantId },
    include: {
      plans: {
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  });
}

/**
 * Free time slots for a service on a given calendar day.
 * Rooms are full-day: a single slot is returned when booked for a night.
 */
export async function getBookableSlots(
  serviceId: string,
  restaurantId: string,
  bookingDate: string
): Promise<BookableSlot[]> {
  const service = await prisma.bookableService.findFirst({
    where: { id: serviceId, restaurantId, isActive: true },
  });
  // Information-only services are shown for display but have no free slots.
  if (!service || !service.isBookable) return [];

  const duration = service.slotDurationMinutes;
  let candidates: { start: number; end: number }[] = [];
  if (service.type === "ROOM") {
    candidates = [{ start: service.openingMinutes, end: service.openingMinutes + duration }];
  } else {
    for (let s = service.openingMinutes; s + duration <= service.closingMinutes; s += duration) {
      candidates.push({ start: s, end: s + duration });
    }
  }

  // Pull bookings around the target day to catch overnight overlaps.
  const [y, m, d] = bookingDate.split("-").map(Number);
  const prevDay = `${new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)}`;
  const nextDay = `${new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)}`;
  const existing = await prisma.booking.findMany({
    where: {
      serviceId,
      status: { in: ["PENDING", "ACCEPTED"] },
      bookingDate: { in: [bookingDate, prevDay, nextDay] },
      // Multi-day memberships do not consume an hourly venue slot.
      durationMinutes: { lte: 1440 },
    },
    select: { bookingDate: true, startMinutes: true, durationMinutes: true },
  });
  const occupied = existing.map((b) => ({
    start: dateToUtcMinutes(b.bookingDate, b.startMinutes),
    end: dateToUtcMinutes(b.bookingDate, b.startMinutes + b.durationMinutes),
  }));

  const free: BookableSlot[] = [];
  const slotStartMs = dateToUtcMinutes(bookingDate, 0);
  const slotEndMs = dateToUtcMinutes(bookingDate, 1440);
  for (const { start, end } of candidates) {
    const cs = dateToUtcMinutes(bookingDate, start);
    const ce = dateToUtcMinutes(bookingDate, end);
    const clashes = occupied.filter((o) => o.start < ce && o.end > cs).length;
    if (clashes < service.venueCount && sliceInsideDay(cs, ce, slotStartMs, slotEndMs)) {
      const endNextDay = end > 1440;
      free.push({
        startMinutes: start,
        endMinutes: end,
        startLabel: minutesToLabel(start),
        endLabel: endNextDay ? `${minutesToLabel(end - 1440)} (+1 day)` : minutesToLabel(end),
      });
    }
  }
  return free;
}

function sliceInsideDay(startMs: number, endMs: number, dayStartMs: number, dayEndMs: number): boolean {
  return startMs < dayEndMs && endMs > dayStartMs;
}

/**
 * Check a customer-picked start/end range against the service's bookable hours
 * and remaining venue capacity. The customer form accepts any custom times, so
 * this is the single place that decides whether that range is actually bookable
 * and returns a calm, user-facing message when it is not.
 */
export async function checkBookingTimeAvailable(input: {
  restaurantId: string;
  serviceId: string;
  bookingDate: string;
  startMinutes: number;
  durationMinutes: number;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const service = await prisma.bookableService.findFirst({
    where: { id: input.serviceId, restaurantId: input.restaurantId, isActive: true },
    select: {
      isBookable: true,
      openingMinutes: true,
      closingMinutes: true,
      venueCount: true,
    },
  });
  if (!service) return { ok: false, error: "This service is not available for booking." };
  if (!service.isBookable) {
    return { ok: false, error: "This service is information-only and cannot be booked online." };
  }

  const openLabel = minutesToLabel(service.openingMinutes);
  const closeLabel = minutesToLabel(service.closingMinutes);
  const endMinutes = input.startMinutes + input.durationMinutes;

  if (
    !Number.isFinite(input.startMinutes) ||
    !Number.isFinite(endMinutes) ||
    input.durationMinutes <= 0 ||
    (input.durationMinutes < 1440 &&
      (input.startMinutes < service.openingMinutes || endMinutes > service.closingMinutes))
  ) {
    return {
      ok: false,
      error: `That time slot is not available. Please choose a custom time within the available slots (${openLabel}–${closeLabel}).`,
    };
  }

  // Pull bookings around the target day to catch overnight overlaps.
  const [y, m, d] = input.bookingDate.split("-").map(Number);
  const prevDay = `${new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)}`;
  const nextDay = `${new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)}`;
  const existing = await prisma.booking.findMany({
    where: {
      serviceId: input.serviceId,
      status: { in: ["PENDING", "ACCEPTED"] },
      bookingDate: { in: [input.bookingDate, prevDay, nextDay] },
      // Multi-day memberships do not consume an hourly venue slot.
      durationMinutes: { lte: 1440 },
    },
    select: { bookingDate: true, startMinutes: true, durationMinutes: true },
  });

  const rangeStart = dateToUtcMinutes(input.bookingDate, input.startMinutes);
  const rangeEnd = rangeStart + input.durationMinutes * 60_000;
  const clashes = existing.filter((b) => {
    const bs = dateToUtcMinutes(b.bookingDate, b.startMinutes);
    const be = bs + b.durationMinutes * 60_000;
    return bs < rangeEnd && be > rangeStart;
  }).length;

  if (clashes >= service.venueCount) {
    return {
      ok: false,
      error:
        "That time slot is already taken. Please choose another custom time within the available slots.",
    };
  }

  return { ok: true };
}

/** Create a booking with race-safe capacity check inside a transaction. */
export async function createBooking(input: {
  restaurantId: string;
  serviceId: string;
  tableSessionId?: string | null;
  contactName: string;
  contactPhone: string;
  note?: string | null;
  bookingDate: string;
  startMinutes: number;
  durationMinutes: number;
  guests?: number;
  planId?: string | null;
}): Promise<{ ok: true; bookingId: string } | { ok: false; error: string }> {
  const service = await prisma.bookableService.findFirst({
    where: { id: input.serviceId, restaurantId: input.restaurantId, isActive: true },
    include: { plans: true },
  });
  if (!service) return { ok: false, error: "Service not found or unavailable" };
  if (!service.isBookable) {
    return { ok: false, error: "This service is information-only and cannot be booked online" };
  }

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: input.restaurantId },
    select: {
      language: true,
      bookingsEnabled: true,
      plan: true,
      featureOverrides: true,
      limitOverrides: true,
      starNumber: true,
    },
  });
  const access = restaurant ? await getEffectiveAccess(restaurant) : null;
  const bookingNotificationLink =
    restaurant && access && isBookingOnlyMode(access, restaurant.bookingsEnabled)
      ? "/bookings-admin/bookings"
      : "/admin/bookings";

  let plan = null;
  if (input.planId) {
    plan = service.plans.find((p) => p.id === input.planId && p.isActive) ?? null;
    if (!plan) return { ok: false, error: "Selected plan is not available" };
  }

  // The plan is authoritative for duration and amount when one is selected.
  const durationMinutes = plan ? plan.durationMinutes : input.durationMinutes;
  const amount = plan ? plan.price : service.price;

  // Only explicit membership plans may span multiple days.
  if (!plan && durationMinutes > 1440) {
    return { ok: false, error: "Invalid slot" };
  }
  if (durationMinutes <= 0 || input.startMinutes < 0 || input.startMinutes >= 1440) {
    return { ok: false, error: "Invalid slot" };
  }
  // Sub-day slots must not cross midnight. A full-day (24h) slot may start at a
  // check-in time and end the next day (e.g. 14:00 -> 14:00 next day).
  if (durationMinutes < 1440 && input.startMinutes + durationMinutes > 1440) {
    return { ok: false, error: "Invalid slot" };
  }
  // Custom start/end times must fall inside the service's bookable hours.
  // A full-day membership is exempt because it intentionally spans the day.
  if (
    durationMinutes < 1440 &&
    (input.startMinutes < service.openingMinutes ||
      input.startMinutes + durationMinutes > service.closingMinutes)
  ) {
    return {
      ok: false,
      error: `That time slot is not available. Please choose a custom time within the available slots (${minutesToLabel(service.openingMinutes)}–${minutesToLabel(service.closingMinutes)}).`,
    };
  }

  return prisma.$transaction(async (tx) => {
    // Serialise capacity checks for this service/day. READ COMMITTED alone lets
    // two concurrent transactions both see the last venue as free and overbook.
    // $executeRaw, not $queryRaw: pg_advisory_xact_lock returns void and Prisma
    // cannot deserialize a void column from a raw SELECT.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking:${input.serviceId}:${input.bookingDate}`}))`;

    // Capacity clashes only apply to same-day slots. Multi-day memberships are
    // sold per plan and do not consume an hourly venue slot.
    if (durationMinutes <= 1440) {
      const [y, m, d] = input.bookingDate.split("-").map(Number);
      const prevDay = `${new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)}`;
      const nextDay = `${new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10)}`;
      const existing = await tx.booking.findMany({
        where: {
          serviceId: input.serviceId,
          status: { in: ["PENDING", "ACCEPTED"] },
          bookingDate: { in: [input.bookingDate, prevDay, nextDay] },
          // Multi-day memberships do not consume an hourly venue slot.
          durationMinutes: { lte: 1440 },
        },
        select: { bookingDate: true, startMinutes: true, durationMinutes: true },
      });
      const cs = dateToUtcMinutes(input.bookingDate, input.startMinutes);
      const ce = cs + durationMinutes * 60_000;
      const clashes = existing.filter((b) => {
        const bs = dateToUtcMinutes(b.bookingDate, b.startMinutes);
        const be = bs + b.durationMinutes * 60_000;
        return bs < ce && be > cs;
      }).length;
      if (clashes >= service.venueCount) {
        return {
          ok: false as const,
          error:
            "That time slot is already taken. Please choose another custom time within the available slots.",
        };
      }
    }

    const booking = await tx.booking.create({
      data: {
        restaurantId: input.restaurantId,
        serviceId: input.serviceId,
        tableSessionId: input.tableSessionId ?? null,
        contactName: input.contactName,
        contactPhone: input.contactPhone,
        note: input.note ?? null,
        bookingDate: input.bookingDate,
        startMinutes: input.startMinutes,
        durationMinutes,
        guests: input.guests ?? 1,
        planId: plan?.id ?? null,
        planName: plan?.name ?? null,
        amount,
      },
      select: { id: true },
    });

    const lang = restaurant?.language ?? "EN";
    await createNotification(
      {
        restaurantId: input.restaurantId,
        type: "NEW_BOOKING",
        title: newBookingTitle(lang, input.contactName),
        message: newBookingMessage(
          lang,
          service.name,
          input.bookingDate,
          input.startMinutes,
          durationMinutes,
          input.guests,
          plan?.name
        ),
        link: bookingNotificationLink,
      },
      tx
    );

    return { ok: true as const, bookingId: booking.id };
  });
}

/** Owner actions on a booking, with tenant isolation. */
export async function updateBookingStatus(
  bookingId: string,
  restaurantId: string,
  status: BookingStatus
): Promise<{ ok: true } | { ok: false; error: string }> {
  const allowed: Record<BookingStatus, BookingStatus[]> = {
    PENDING: ["ACCEPTED", "REJECTED", "CANCELLED"],
    ACCEPTED: ["REJECTED", "COMPLETED", "CANCELLED"],
    REJECTED: [],
    COMPLETED: [],
    CANCELLED: [],
  };
  const existing = await prisma.booking.findFirst({
    where: { id: bookingId, restaurantId },
    select: { id: true, status: true, amount: true },
  });
  if (!existing) return { ok: false, error: "Booking not found" };
  if (existing.status === status) return { ok: false, error: "Booking is already in that status" };
  if (!allowed[existing.status].includes(status)) {
    return { ok: false, error: "Cannot move a booking to that status" };
  }

  if (status === "COMPLETED") {
    const paidAt = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.booking.update({
        where: { id: bookingId },
        data: { status, paidAt },
      });
      // A completed booking represents money collected at the counter; only
      // bookings with a priced plan/service contribute to revenue.
      if (existing.amount != null && Number(existing.amount) > 0) {
        await tx.payment.upsert({
          where: { bookingId },
          update: {},
          create: {
            restaurantId,
            type: "BOOKING",
            bookingId,
            amount: existing.amount,
            paidAt,
            businessDate: businessDateOf(paidAt),
          },
        });
      }
    });
    return { ok: true };
  }

  await prisma.booking.update({ where: { id: bookingId }, data: { status } });
  return { ok: true };
}

export async function getAdminBookings(restaurantId: string, bookingDate?: string) {
  return prisma.booking.findMany({
    where: { restaurantId, ...(bookingDate ? { bookingDate } : {}) },
    orderBy: [{ bookingDate: "desc" }, { startMinutes: "asc" }, { createdAt: "asc" }],
    include: {
      service: { select: { name: true, type: true } },
    },
    take: 500,
  });
}

/** Accepted bookings that haven't been marked paid/completed yet (all dates). */
export async function getAwaitingPaymentBookings(restaurantId: string) {
  return prisma.booking.findMany({
    where: { restaurantId, status: "ACCEPTED" },
    orderBy: [{ bookingDate: "asc" }, { startMinutes: "asc" }, { createdAt: "asc" }],
    include: {
      service: { select: { name: true, type: true } },
    },
    take: 500,
  });
}

/** Bookings for the phone number presented by a customer. */
export async function getCustomerBookings(restaurantId: string, contactPhone: string) {
  return prisma.booking.findMany({
    where: { restaurantId, contactPhone },
    orderBy: [{ bookingDate: "desc" }, { startMinutes: "asc" }],
    include: { service: { select: { name: true, type: true } } },
    take: 20,
  });
}
