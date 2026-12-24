import { describe, expect, it } from "vitest";
import { bookingServiceSchema } from "@/lib/booking-service-schema";

describe("bookingServiceSchema", () => {
  it("accepts a minimal valid service", () => {
    const result = bookingServiceSchema.safeParse({ name: "Deluxe Room", type: "ROOM" });
    expect(result.success).toBe(true);
  });

  it("rejects closing time that is not after opening time", () => {
    const result = bookingServiceSchema.safeParse({
      name: "Deluxe Room",
      type: "ROOM",
      openingMinutes: 600,
      closingMinutes: 500,
    });
    expect(result.success).toBe(false);
  });
});
