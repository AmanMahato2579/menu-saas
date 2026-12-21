import { prisma } from "@/lib/prisma";
import { startOfBusinessDay, todayInRestaurantTz } from "@/lib/db";
import { formatCurrency, formatDateShort } from "@/lib/utils";
import { minutesToLabel } from "@/lib/booking-time";

export interface AttentionDetail {
  id: string;
  primary: string;
  secondary: string;
  /** A booking whose requested date has already passed. */
  pastDue?: boolean;
}

export interface AttentionItem {
  id: string;
  count: number;
  labelEn: string;
  labelNep: string;
  hintEn: string;
  hintNep: string;
  href: string;
  tone: "violet" | "amber" | "green" | "muted";
  details: AttentionDetail[];
}

export interface TimelineItem {
  id: string;
  time: string;
  relativeEn: string;
  relativeNep: string;
  titleEn: string;
  titleNep: string;
  detailEn: string;
  detailNep: string;
  tone: "violet" | "amber" | "green" | "muted";
  href: string;
}

export interface SetupStep {
  id: string;
  done: boolean;
  labelEn: string;
  labelNep: string;
  href: string;
}

function timeLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kathmandu",
  }).format(date);
}

function relativeLabel(date: Date): { en: string; nep: string } {
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 1) return { en: "Just now", nep: "अहिले" };
  if (minutes < 60) return { en: `${minutes} min ago`, nep: `${minutes} मिनेट अघि` };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { en: `${hours}h ago`, nep: `${hours} घण्टा अघि` };
  return { en: `${Math.floor(hours / 24)}d ago`, nep: `${Math.floor(hours / 24)} दिन अघि` };
}

function dateLabel(dateKey: string): string {
  return formatDateShort(`${dateKey}T00:00:00.000Z`);
}

function itemSummary(items: { menuItemName: string; quantity: number }[]): string {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item.menuItemName, (counts.get(item.menuItemName) ?? 0) + item.quantity);
  }
  const summary = Array.from(counts, ([name, quantity]) => `${quantity}× ${name}`).join(", ");
  return summary || "No items listed";
}

/**
 * Real, derived signals for the admin dashboard. No invented metrics: every
 * number, date and activity row comes from this restaurant's own data.
 */
export async function getDashboardOverview(
  restaurantId: string,
  options: { currency: string; bookingsEnabled: boolean; restaurantName: string }
) {
  const today = startOfBusinessDay();
  const dateKey = todayInRestaurantTz();

  const [pendingOrders, pendingBookings, pendingBookingDates, pendingOrderRows, pendingBookingRows, awaitingPaymentCount, awaitingPaymentRows, waitingItems, kitchenRows, activeSessions, activeSessionRows, menuCount, tableCount, serviceCount, photoCount, todayBookings, recentOrders, recentBookings, recentPayments] =
    await Promise.all([
      // Only requests that still belong to an open table need a reply.
      prisma.order.count({
        where: { restaurantId, status: "PENDING", tableSession: { status: "ACTIVE" } },
      }),
      prisma.booking.count({ where: { restaurantId, status: "PENDING" } }),
      prisma.booking.groupBy({
        by: ["bookingDate"],
        where: { restaurantId, status: "PENDING" },
        _count: { _all: true },
        orderBy: { bookingDate: "asc" },
      }),
      prisma.order.findMany({
        where: { restaurantId, status: "PENDING", tableSession: { status: "ACTIVE" } },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: {
          id: true,
          orderNumber: true,
          createdAt: true,
          tableNumber: true,
          orderItems: { select: { menuItemName: true, quantity: true }, take: 4 },
          tableSession: {
            select: { id: true, table: { select: { tableNumber: true } } },
          },
        },
      }),
      prisma.booking.findMany({
        where: { restaurantId, status: "PENDING" },
        orderBy: [{ bookingDate: "asc" }, { startMinutes: "asc" }],
        take: 4,
        select: {
          id: true,
          contactName: true,
          bookingDate: true,
          startMinutes: true,
          guests: true,
          service: { select: { name: true } },
        },
      }),
      // Accepted but not marked paid/completed yet — easy to forget across dates.
      prisma.booking.count({ where: { restaurantId, status: "ACCEPTED" } }),
      prisma.booking.findMany({
        where: { restaurantId, status: "ACCEPTED" },
        orderBy: [{ bookingDate: "asc" }, { startMinutes: "asc" }],
        take: 4,
        select: {
          id: true,
          contactName: true,
          bookingDate: true,
          startMinutes: true,
          guests: true,
          amount: true,
          planName: true,
          service: { select: { name: true } },
        },
      }),
      // Stale items left NEW/PREPARING on completed or closed sessions are
      // historical data — they are not work waiting in today's kitchen.
      prisma.orderItem.count({
        where: {
          status: { in: ["NEW", "PREPARING"] },
          order: {
            restaurantId,
            status: { in: ["ACCEPTED", "PREPARING", "READY"] },
            tableSession: { status: "ACTIVE" },
          },
        },
      }),
      prisma.orderItem.findMany({
        where: {
          status: { in: ["NEW", "PREPARING"] },
          order: {
            restaurantId,
            status: { in: ["ACCEPTED", "PREPARING", "READY"] },
            tableSession: { status: "ACTIVE" },
          },
        },
        orderBy: { createdAt: "asc" },
        take: 30,
        select: {
          id: true,
          menuItemName: true,
          quantity: true,
          createdAt: true,
          order: {
            select: {
              id: true,
              orderNumber: true,
              createdAt: true,
              tableNumber: true,
              tableSession: {
                select: { id: true, table: { select: { tableNumber: true } } },
              },
            },
          },
        },
      }),
      prisma.tableSession.count({ where: { restaurantId, status: "ACTIVE" } }),
      prisma.tableSession.findMany({
        where: { restaurantId, status: "ACTIVE" },
        orderBy: { startedAt: "desc" },
        take: 4,
        select: {
          id: true,
          startedAt: true,
          customerName: true,
          table: { select: { tableNumber: true } },
          orders: { select: { id: true } },
        },
      }),
      prisma.menuItem.count({ where: { restaurantId } }),
      prisma.table.count({ where: { restaurantId } }),
      prisma.bookableService.count({ where: { restaurantId } }),
      prisma.bookableService.count({ where: { restaurantId, imageUrl: { not: null } } }),
      prisma.booking.count({ where: { restaurantId, bookingDate: dateKey } }),
      prisma.order.findMany({
        where: { restaurantId, createdAt: { gte: today } },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          createdAt: true,
          tableNumber: true,
          tableSession: { select: { table: { select: { tableNumber: true } } } },
        },
      }),
      prisma.booking.findMany({
        where: { restaurantId, createdAt: { gte: today } },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: {
          id: true,
          contactName: true,
          status: true,
          createdAt: true,
          bookingDate: true,
          startMinutes: true,
          service: { select: { name: true } },
        },
      }),
      prisma.payment.findMany({
        where: { restaurantId, paidAt: { gte: today } },
        orderBy: { paidAt: "desc" },
        take: 3,
        select: { id: true, amount: true, paidAt: true, type: true, note: true },
      }),
    ]);

  const bookingDateHint = pendingBookingDates.length
    ? `${pendingBookingDates
        .slice(0, 3)
        .map((group) => `${dateLabel(group.bookingDate)} (${group._count._all})`)
        .join(" · ")}${pendingBookingDates.length > 3 ? ` · +${pendingBookingDates.length - 3} dates` : ""}`
    : null;
  const firstBookingDate = pendingBookingDates[0]?.bookingDate;

  const orderDetails: AttentionDetail[] = pendingOrderRows.map((order) => {
    const tableNumber = order.tableNumber ?? order.tableSession.table.tableNumber;
    return {
      id: `order-${order.id}`,
      primary: `#${order.orderNumber} · Table ${tableNumber}`,
      secondary: `${timeLabel(order.createdAt)} · ${itemSummary(order.orderItems)}`,
    };
  });

  const bookingDetails: AttentionDetail[] = pendingBookingRows.map((booking) => ({
    id: `booking-${booking.id}`,
    primary: `${booking.contactName} · ${booking.service.name}`,
    secondary: `${dateLabel(booking.bookingDate)} · ${minutesToLabel(booking.startMinutes)} · ${booking.guests} ${booking.guests === 1 ? "guest" : "guests"}`,
    pastDue: booking.bookingDate < dateKey,
  }));

  const awaitingPaymentDetails: AttentionDetail[] = awaitingPaymentRows.map((booking) => ({
    id: `unpaid-${booking.id}`,
    primary: `${booking.contactName} · ${booking.service.name}`,
    secondary: `${dateLabel(booking.bookingDate)} · ${minutesToLabel(booking.startMinutes)}${booking.amount ? ` · ${formatCurrency(Number(booking.amount), options.currency)}` : ""}`,
    pastDue: booking.bookingDate < dateKey,
  }));

  const kitchenGroups = new Map<string, {
    sessionId: string;
    tableNumber: number;
    orderNumbers: Set<number>;
    items: Map<string, number>;
    since: Date;
  }>();
  for (const row of kitchenRows) {
    const sessionId = row.order.tableSession.id;
    const tableNumber = row.order.tableNumber ?? row.order.tableSession.table.tableNumber;
    const group = kitchenGroups.get(sessionId) ?? {
      sessionId,
      tableNumber,
      orderNumbers: new Set<number>(),
      items: new Map<string, number>(),
      since: row.order.createdAt,
    };
    group.orderNumbers.add(row.order.orderNumber);
    group.items.set(row.menuItemName, (group.items.get(row.menuItemName) ?? 0) + row.quantity);
    if (row.order.createdAt < group.since) group.since = row.order.createdAt;
    kitchenGroups.set(sessionId, group);
  }
  const kitchenDetails: AttentionDetail[] = Array.from(kitchenGroups.values())
    .sort((a, b) => a.since.getTime() - b.since.getTime())
    .slice(0, 4)
    .map((group) => ({
      id: `kitchen-${group.sessionId}`,
      primary: `Table ${group.tableNumber} · ${Array.from(group.orderNumbers, (n) => `#${n}`).join(", ")}`,
      secondary: `${timeLabel(group.since)} · ${itemSummary(Array.from(group.items, ([name, quantity]) => ({ menuItemName: name, quantity })))}`,
    }));

  const activeSessionDetails: AttentionDetail[] = activeSessionRows.map((session) => ({
    id: `session-${session.id}`,
    primary: `Table ${session.table.tableNumber}${session.customerName ? ` · ${session.customerName}` : ""}`,
    secondary: `${timeLabel(session.startedAt)} · ${session.orders.length} ${session.orders.length === 1 ? "order" : "orders"}`,
  }));

  const attentionList: AttentionItem[] = [
    {
      id: "orders",
      count: pendingOrders,
      labelEn: "New orders to accept",
      labelNep: "स्वीकार गर्नुपर्ने नयाँ अर्डर",
      hintEn: orderDetails[0] ? `Newest ${orderDetails[0].secondary.split(" · ")[0]}` : "Customers are waiting for a reply",
      hintNep: orderDetails[0] ? `नयाँ ${orderDetails[0].secondary.split(" · ")[0]}` : "ग्राहकहरू जवाफ पर्खिरहेका छन्",
      href: pendingOrderRows[0] ? `/admin/orders?session=${pendingOrderRows[0].tableSession.id}` : "/admin/orders",
      tone: "violet",
      details: orderDetails,
    },
    {
      id: "bookings",
      count: pendingBookings,
      labelEn: "Bookings awaiting confirmation",
      labelNep: "पुष्टि पर्खिरहेका बुकिङ",
      hintEn: bookingDateHint ? `Requested dates: ${bookingDateHint}` : "Review and confirm requests",
      hintNep: bookingDateHint ? `अनुरोध गरिएका मितिहरू: ${bookingDateHint}` : "अनुरोधहरू हेरी पुष्टि गर्नुहोस्",
      href: firstBookingDate ? `/admin/bookings?date=${firstBookingDate}` : "/admin/bookings",
      tone: "amber",
      details: bookingDetails,
    },
    {
      id: "awaiting-payment",
      count: awaitingPaymentCount,
      labelEn: "Accepted bookings awaiting payment",
      labelNep: "भुक्तानी पर्खिरहेका स्वीकृत बुकिङ",
      hintEn: awaitingPaymentDetails[0] ? "Accepted but not marked paid yet" : "Mark as paid when you collect the money",
      hintNep: awaitingPaymentDetails[0] ? "स्वीकृत तर भुक्तानी चिन्ह लगाइएको छैन" : "रकम लिँदा भुक्तानी चिन्ह लगाउनुहोस्",
      href: "/admin/bookings?view=awaiting-payment",
      tone: "violet",
      details: awaitingPaymentDetails,
    },
    {
      id: "kitchen",
      count: waitingItems,
      labelEn: "Items in the preparation queue",
      labelNep: "तयारी क्युमा रहेका वस्तु",
      hintEn: "New and preparing items on active orders",
      hintNep: "चालू अर्डरहरूमा नयाँ र तयारीमा रहेका वस्तु",
      href: kitchenDetails[0] ? `/admin/orders?session=${kitchenDetails[0].id.replace("kitchen-", "")}` : "/admin/orders",
      tone: "amber",
      details: kitchenDetails,
    },
    {
      id: "tables",
      count: activeSessions,
      labelEn: "Active table sessions",
      labelNep: "चालू टेबल सेसन",
      hintEn: "Guests currently being served",
      hintNep: "अहिले सेवा गरिँदै रहेका पाहुना",
      href: "/admin/tables",
      tone: "muted",
      details: activeSessionDetails,
    },
  ];
  const attention = attentionList.filter((item) => item.count > 0);

  const timeline: TimelineItem[] = [
    ...recentOrders.map((order) => {
      const relative = relativeLabel(order.createdAt);
      const tableNumber = order.tableNumber ?? order.tableSession?.table.tableNumber;
      return {
        id: `order-${order.id}`,
        time: timeLabel(order.createdAt),
        relativeEn: relative.en,
        relativeNep: relative.nep,
        titleEn: `New order #${order.orderNumber}`,
        titleNep: `नयाँ अर्डर #${order.orderNumber}`,
        detailEn: tableNumber ? `From table ${tableNumber}` : "Placed from a QR menu",
        detailNep: tableNumber ? `टेबल ${tableNumber} बाट` : "QR मेनुबाट अर्डर",
        tone: "violet" as const,
        href: "/admin/orders",
      };
    }),
    ...recentBookings.map((booking) => {
      const relative = relativeLabel(booking.createdAt);
      return {
        id: `booking-${booking.id}`,
        time: timeLabel(booking.createdAt),
        relativeEn: relative.en,
        relativeNep: relative.nep,
        titleEn: `Booking request · ${booking.service.name}`,
        titleNep: `बुकिङ अनुरोध · ${booking.service.name}`,
        detailEn: `${booking.contactName} · ${minutesToLabel(booking.startMinutes)}`,
        detailNep: `${booking.contactName} · ${minutesToLabel(booking.startMinutes)}`,
        tone: "amber" as const,
        href: "/admin/bookings",
      };
    }),
    ...recentPayments.map((payment) => {
      const relative = relativeLabel(payment.paidAt);
      return {
        id: `payment-${payment.id}`,
        time: timeLabel(payment.paidAt),
        relativeEn: relative.en,
        relativeNep: relative.nep,
        titleEn: `Payment received · ${formatCurrency(Number(payment.amount), options.currency)}`,
        titleNep: `भुक्तानी प्राप्त · ${formatCurrency(Number(payment.amount), options.currency)}`,
        detailEn: payment.type === "BOOKING" ? "Completed booking" : "Table checkout",
        detailNep: payment.type === "BOOKING" ? "सम्पन्न बुकिङ" : "टेबल चेकआउट",
        tone: "green" as const,
        href: "/admin/revenue",
      };
    }),
  ]
    .sort((a, b) => {
      const parse = (item: TimelineItem) => {
        const [h, m] = item.time.split(":");
        return Number(h) * 60 + Number(m);
      };
      return parse(b) - parse(a);
    })
    .slice(0, 5);

  const setup: SetupStep[] = [
    {
      id: "details",
      done: Boolean(options.restaurantName),
      labelEn: "Business details",
      labelNep: "व्यवसाय विवरण",
      href: "/admin/settings",
    },
    {
      id: "menu",
      done: menuCount > 0,
      labelEn: "Catalogue added",
      labelNep: "क्याटलग थपियो",
      href: "/admin/menu",
    },
    {
      id: "tables",
      done: tableCount > 0,
      labelEn: "Tables & QR codes ready",
      labelNep: "टेबल र QR कोड तयार",
      href: "/admin/tables",
    },
    ...(options.bookingsEnabled
      ? [
          {
            id: "service",
            done: serviceCount > 0,
            labelEn: "First bookable service",
            labelNep: "पहिलो बुक हुने सेवा",
            href: "/admin/bookings/services",
          },
          {
            id: "photo",
            done: photoCount > 0,
            labelEn: "Service photo added",
            labelNep: "सेवाको फोटो थपियो",
            href: "/admin/bookings/services",
          },
        ]
      : []),
  ];

  return { attention, timeline, setup, bookingsToday: todayBookings };
}
