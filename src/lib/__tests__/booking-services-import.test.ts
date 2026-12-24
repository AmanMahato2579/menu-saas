import { describe, expect, it } from "vitest";
import { BOOKING_SERVICES_IMPORT_TEMPLATE, parseBookingServicesText } from "@/lib/booking-services-import";

describe("parseBookingServicesText", () => {
  it("parses the copyable template cleanly without errors", () => {
    const result = parseBookingServicesText(BOOKING_SERVICES_IMPORT_TEMPLATE);
    expect(result.errors).toEqual([]);
    expect(result.services).toHaveLength(1);
    expect(result.services[0]).toMatchObject({
      name: "Deluxe Room",
      type: "ROOM",
      price: 4500,
      capacity: 2,
      venueCount: 3,
      slotDurationMinutes: 120,
      openingMinutes: 480,
      closingMinutes: 1320,
      isBookable: true,
      isActive: true,
      imageUrl: "https://example.com/room.jpg",
    });
  });

  it("applies common defaults and parses multiple services in one paste", () => {
    const result = parseBookingServicesText(`
      ## Create bookable services
      Type | Pool
      Available from | 07:00
      Available until | 21:00
      Duration | 90 minutes
      Bookable | ON

      Service 1: Family Pool Pass
      Price | Rs. 1,200
      Venue Count | 4

      Service 2: Sunset Kayak
      Type | Adventure
      Duration | 2 hours
      Available from | 02:00 PM
      Available until | 06:00 PM
      Bookable | OFF
      Photo URL | None
    `);

    expect(result.errors).toEqual([]);
    expect(result.services).toHaveLength(2);
    expect(result.services[0]).toMatchObject({
      name: "Family Pool Pass",
      type: "POOL",
      price: 1200,
      venueCount: 4,
      slotDurationMinutes: 90,
      openingMinutes: 420,
      closingMinutes: 1260,
      isBookable: true,
    });
    expect(result.services[1]).toMatchObject({
      name: "Sunset Kayak",
      type: "ADVENTURE",
      slotDurationMinutes: 120,
      openingMinutes: 840,
      closingMinutes: 1080,
      isBookable: false,
      imageUrl: "",
    });
  });

  it("reports validation errors instead of importing invalid rows", () => {
    const result = parseBookingServicesText(`
      Service 1: Broken Service
      Price | free
      Capacity | 999
      Duration | 10 minutes
      Available from | 22:00
      Available until | 08:00
      Photo URL | not-a-url
    `);

    expect(result.services).toHaveLength(1);
    expect(result.errors).toEqual([
      "Could not read the price for “Broken Service”.",
      "Capacity for “Broken Service” must be between 1 and 500.",
      "Duration for “Broken Service” must be between 30 minutes and 24 hours.",
      "Available until must be after Available from for “Broken Service”.",
      "The photo URL for “Broken Service” must be an HTTP(S) URL or a menu upload path.",
    ]);
  });

  it("requires at least one service", () => {
    const result = parseBookingServicesText("Type | Room\nPrice | 1000");
    expect(result.services).toEqual([]);
    expect(result.errors).toContain("No bookable services found. Include headings such as “Service 1: Deluxe Room”.");
  });
});
