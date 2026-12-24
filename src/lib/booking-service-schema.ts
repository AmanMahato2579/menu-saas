import { z } from "zod";

/**
 * Shared validation for BookableService create/update payloads.
 * Kept in `src/lib` so the single-service route and the bulk import route
 * enforce identical rules.
 */
export const bookingServiceSchema = z
  .object({
    name: z.string().trim().min(1).max(100),
    type: z.enum(["ROOM", "POOL", "TABLE_GAME", "ADVENTURE", "OTHER"]),
    description: z.string().max(1000).optional().nullable(),
    price: z.coerce.number().min(0).default(0),
    imageUrl: z.string().trim().max(2048).optional().nullable().or(z.literal("")).refine(
      (v) => !v || v === "" || v.startsWith("/uploads/menu/") || /^https?:\/\//i.test(v),
      "Image URL must be an HTTP(S) URL or a menu upload path"
    ),
    capacity: z.coerce.number().int().min(1).max(500).default(2),
    venueCount: z.coerce.number().int().min(1).max(100).default(1),
    slotDurationMinutes: z.coerce.number().int().min(30).max(1440).default(60),
    openingMinutes: z.coerce.number().int().min(0).max(1439).default(480),
    closingMinutes: z.coerce.number().int().min(1).max(1440).default(1380),
    isBookable: z.boolean().default(true),
    isActive: z.boolean().default(true),
    sortOrder: z.coerce.number().int().default(0),
  })
  .superRefine((data, ctx) => {
    if (data.openingMinutes >= data.closingMinutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Available until must be after Available from",
        path: ["closingMinutes"],
      });
    }
  });
