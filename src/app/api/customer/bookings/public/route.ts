import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createBooking, checkBookingTimeAvailable, getCustomerBookings } from "@/lib/db";
import { getEffectiveAccess, canBook } from "@/lib/plans";
import { apiError, handleRouteError, readJson } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { newRequestId } from "@/lib/logger";

const createSchema = z.object({
  slug: z.string().min(1),
  serviceId: z.string().min(1),
  bookingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startMinutes: z.coerce.number().int().min(0).max(1439),
  durationMinutes: z.coerce.number().int().min(30).max(525600),
  contactName: z.string().trim().min(1).max(80),
  contactPhone: z.string().trim().min(4).max(30),
  guests: z.coerce.number().int().min(1).max(500).default(1),
  note: z.string().trim().max(500).optional(),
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

    const { slug, serviceId, bookingDate, startMinutes, durationMinutes, contactName, contactPhone, guests, note, planId } = parsed.data;

    const restaurant = await prisma.restaurant.findFirst({
      where: { slug, isActive: true },
      select: {
        id: true,
        bookingsEnabled: true,
        plan: true,
        featureOverrides: true,
        limitOverrides: true,
        starNumber: true,
      },
    });
    if (!restaurant) return apiError("Restaurant is unavailable", 404, { requestId });

    const access = await getEffectiveAccess(restaurant);
    if (!canBook(access, restaurant.bookingsEnabled)) {
      return apiError("Bookings are not available at this restaurant.", 403, { requestId });
    }

    const service = await prisma.bookableService.findFirst({
      where: { id: serviceId, restaurantId: restaurant.id, isActive: true },
      select: { id: true },
    });
    if (!service) return apiError("Service not found", 404, { requestId });

    // Re-check the requested range before insert so guests get a friendly,
    // specific message when a custom time falls outside the bookable hours or
    // overlaps fully-booked venues.
    // Multi-day membership plans do not consume an hourly slot.
    if (durationMinutes <= 1440) {
      const timeCheck = await checkBookingTimeAvailable({
        restaurantId: restaurant.id,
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
      restaurantId: restaurant.id,
      serviceId,
      tableSessionId: null,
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
    return handleRouteError(error, { route: "POST /api/customer/bookings/public", requestId });
  }
}

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    if (!rateLimit(`booking-lookup:${clientIp(req)}`, 20, 60_000)) {
      return apiError("Too many lookups. Try again in a minute.", 429, { requestId });
    }

    const { searchParams } = new URL(req.url);
    const slug = searchParams.get("slug");
    const phone = searchParams.get("phone");
    if (!slug || !phone) return apiError("Missing parameters", 400, { requestId });

    const restaurant = await prisma.restaurant.findFirst({
      where: { slug, isActive: true },
      select: { id: true },
    });
    if (!restaurant) return apiError("Restaurant is unavailable", 404, { requestId });

    const bookings = await getCustomerBookings(restaurant.id, phone);
    return NextResponse.json(bookings);
  } catch (error) {
    return handleRouteError(error, { route: "GET /api/customer/bookings/public", requestId });
  }
}
