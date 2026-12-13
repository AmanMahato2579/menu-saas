import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createBooking, checkBookingTimeAvailable, getCustomerBookings } from "@/lib/db";
import { getEffectiveAccess, canBook } from "@/lib/plans";
import { apiError, handleRouteError, readJson } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { newRequestId } from "@/lib/logger";

const createSchema = z.object({
  token: z.string().min(1),
  serviceId: z.string().min(1),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinutes: z.coerce.number().int().min(0).max(1439),
  durationMinutes: z.coerce.number().int().min(30).max(525600),
  contactName: z.string().trim().min(1).max(80),
  contactPhone: z.string().trim().min(4).max(30),
  guests: z.coerce.number().int().min(1).max(500).default(1),
  note: z.string().trim().max(500).optional(),
  sessionId: z.string().optional(),
  planId: z.string().optional(),
});

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    if (!rateLimit(`booking:${clientIp(req)}`, 6, 60_000)) {
      return apiError("Too many booking attempts. Try again in a minute.", 429, { requestId });
    }

    const parsed = await readJson(req, createSchema);
    if (!parsed.ok) return parsed.response;

    const { token, serviceId, bookingDate, startMinutes, durationMinutes, contactName, contactPhone, guests, note, sessionId, planId } =
      parsed.data;

    const table = await prisma.table.findFirst({
      where: { qrToken: token, isActive: true, restaurant: { isActive: true } },
    });
    if (!table) return apiError("Table is unavailable", 404, { requestId });

    const restaurantMetadata = await prisma.restaurant.findUnique({
      where: { id: table.restaurantId },
      select: {
        plan: true,
        featureOverrides: true,
        limitOverrides: true,
        starNumber: true,
        bookingsEnabled: true,
      },
    });
    if (!restaurantMetadata) return apiError("Restaurant is unavailable", 404, { requestId });
    const access = await getEffectiveAccess(restaurantMetadata);
    if (!canBook(access, restaurantMetadata.bookingsEnabled)) {
      return apiError("Bookings are not available at this restaurant.", 403, { requestId });
    }

    // A booking may be linked to the guest's active table session, but only if
    // that session actually belongs to this table and restaurant.
    if (sessionId) {
      const linkedSession = await prisma.tableSession.findFirst({
        where: { id: sessionId, tableId: table.id, restaurantId: table.restaurantId },
        select: { id: true },
      });
      if (!linkedSession) return apiError("Table session not found", 404, { requestId });
    }

    // Re-check the requested range before insert so guests get a friendly,
    // specific message when a custom time falls outside the bookable hours or
    // overlaps fully-booked venues.
    // Multi-day membership plans do not consume an hourly slot.
    if (durationMinutes <= 1440) {
      const timeCheck = await checkBookingTimeAvailable({
        restaurantId: table.restaurantId,
        serviceId,
        bookingDate,
        startMinutes,
        durationMinutes,
      });
      if (!timeCheck.ok) {
        return apiError(timeCheck.error, 409, { requestId });
      }
    }

    const result = await createBooking({
      restaurantId: table.restaurantId,
      serviceId,
      tableSessionId: sessionId || null,
      contactName,
      contactPhone,
      note,
      bookingDate,
      startMinutes,
      durationMinutes,
      guests,
      planId,
    });
    if (!result.ok) return apiError(result.error, 409, { requestId });
    return NextResponse.json({ id: result.bookingId }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, { route: "POST /api/customer/bookings", requestId });
  }
}

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    // Phone lookups are enumerable; throttle them per source IP.
    if (!rateLimit(`booking-lookup:${clientIp(req)}`, 20, 60_000)) {
      return apiError("Too many lookups. Try again in a minute.", 429, { requestId });
    }

    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");
    const phone = searchParams.get("phone");
    if (!token || !phone) return apiError("Missing parameters", 400, { requestId });

    const table = await prisma.table.findFirst({
      where: { qrToken: token, isActive: true, restaurant: { isActive: true } },
    });
    if (!table) return apiError("Table is unavailable", 404, { requestId });

    const restaurantMetadata = await prisma.restaurant.findUnique({
      where: { id: table.restaurantId },
      select: {
        plan: true,
        featureOverrides: true,
        limitOverrides: true,
        starNumber: true,
        bookingsEnabled: true,
      },
    });
    if (!restaurantMetadata) return apiError("Restaurant is unavailable", 404, { requestId });
    const access = await getEffectiveAccess(restaurantMetadata);
    if (!canBook(access, restaurantMetadata.bookingsEnabled)) {
      return apiError("Bookings are not available at this restaurant.", 403, { requestId });
    }

    const bookings = await getCustomerBookings(table.restaurantId, phone);
    return NextResponse.json(bookings);
  } catch (error) {
    return handleRouteError(error, { route: "GET /api/customer/bookings", requestId });
  }
}
