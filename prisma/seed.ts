import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { businessDateOf } from "../src/lib/business-date";

const prisma = new PrismaClient();

// Plans are created by the Super Admin in "Plans & Pricing". Nothing is
// preset here on purpose, so every plan is named and configured by you.

async function main() {
  const superAdminEmail = "admin@menusaas.com";
  const passwordHash = await bcrypt.hash("Admin123!", 10);

  const existingSuperAdmin = await prisma.user.findUnique({
    where: { email: superAdminEmail },
  });

  if (!existingSuperAdmin) {
    await prisma.user.create({
      data: {
        email: superAdminEmail,
        name: "Super Admin",
        passwordHash,
        role: "SUPER_ADMIN",
      },
    });
    console.log(`Created Super Admin: ${superAdminEmail} / Admin123!`);
  }

  const restaurantAdminEmail = "owner@demo.com";
  let restaurant = await prisma.restaurant.findUnique({
    where: { slug: "demo-restaurant" },
  });

  if (!restaurant) {
    const createdRestaurant = await prisma.restaurant.create({
      data: {
        name: "Demo Momo House",
        slug: "demo-restaurant",
        description: "Authentic Nepali Momo & Fast Food",
        currency: "Rs.",
        taxRate: 13,
        isTaxEnabled: true,
        serviceChargeRate: 10,
        isServiceChargeEnabled: true,
        isActive: true,
        plan: "STAR",
        starNumber: 1,
        subscriptionStatus: "ACTIVE",
        subscriptionStart: new Date(),
        neverExpires: true,
        autoOff: true,
      },
    });

    restaurant = createdRestaurant;

    await prisma.user.create({
      data: {
        email: restaurantAdminEmail,
        name: "Demo Owner",
        passwordHash: await bcrypt.hash("Owner123!", 10),
        role: "RESTAURANT_ADMIN",
        restaurantId: createdRestaurant.id,
      },
    });

    await prisma.table.createMany({
      data: Array.from({ length: 5 }).map((_, i) => ({
        restaurantId: createdRestaurant.id,
        tableNumber: i + 1,
        qrToken: `demo-table-${i + 1}`,
      })),
    });
  }

  if (!restaurant) throw new Error("Unable to create or load the demo restaurant.");

  // Create Categories & Items if empty
  const catCount = await prisma.category.count({ where: { restaurantId: restaurant.id } });
  if (catCount === 0) {
    const steamCat = await prisma.category.create({
      data: {
        restaurantId: restaurant.id,
        name: "Steam Momo",
        description: "Freshly steamed dumplings served with tomato-sesame chutney",
      },
    });

    const cmomoCat = await prisma.category.create({
      data: {
        restaurantId: restaurant.id,
        name: "Chilly Momo",
        description: "Tossed in spicy capsicum chili garlic gravy",
      },
    });

    const drinksCat = await prisma.category.create({
      data: {
        restaurantId: restaurant.id,
        name: "Beverages",
        description: "Refreshing cold drinks & teas",
      },
    });

    // Steam Momo item with variants
    const momoItem = await prisma.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId: steamCat.id,
        name: "Steamed Momo",
        description: "Traditional Nepali dumplings",
        price: 180,
        ingredients: "Flour, Onion, Ginger, Garlic, Spices",
        hasSpicyOption: true,
        hasNoteOption: true,
      },
    });

    await prisma.menuItemVariant.createMany({
      data: [
        { menuItemId: momoItem.id, name: "Veg", price: 150 },
        { menuItemId: momoItem.id, name: "Chicken", price: 180 },
        { menuItemId: momoItem.id, name: "Buff", price: 170 },
      ],
    });

    // Chilly Momo item
    const cmomoItem = await prisma.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId: cmomoCat.id,
        name: "C-Momo Special",
        description: "Pan fried momo tossed in hot chili salsa",
        price: 220,
        ingredients: "Chili Sauce, Onion, Capsicum",
        hasSpicyOption: true,
        hasNoteOption: true,
      },
    });

    await prisma.menuItemVariant.createMany({
      data: [
        { menuItemId: cmomoItem.id, name: "Veg C-Momo", price: 190 },
        { menuItemId: cmomoItem.id, name: "Chicken C-Momo", price: 230 },
      ],
    });

    // Drink item
    await prisma.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId: drinksCat.id,
        name: "Fresh Lemon Soda",
        description: "Sweet and salted lemon soda",
        price: 90,
        hasSpicyOption: false,
        hasNoteOption: true,
      },
    });

    console.log("Seeded menu categories, items, and variants.");
  }

  // Keep the original demo restaurant bookable so the existing smoke suite has
  // a service to exercise.
  const demoServiceCount = await prisma.bookableService.count({
    where: { restaurantId: restaurant.id },
  });
  if (demoServiceCount === 0) {
    await prisma.bookableService.create({
      data: {
        restaurantId: restaurant.id,
        name: "Rooftop Table",
        type: "OTHER",
        description: "Private rooftop table for up to 4 guests",
        price: 500,
        capacity: 4,
        // One rooftop table: a booked time slot must be blocked for everyone.
        venueCount: 1,
        slotDurationMinutes: 60,
        openingMinutes: 600,
        closingMinutes: 1380,
      },
    });
  }

  await seedDemoRevenue(restaurant.id);
}

const SEED_REVENUE_NOTE = "seed:revenue:v1";

/**
 * Demo payments spread across the last year so the revenue filters can be
 * verified on a fresh install. Idempotent via a marker note on every row.
 */
async function seedDemoRevenue(restaurantId: string) {
  const existing = await prisma.payment.count({
    where: { restaurantId, note: SEED_REVENUE_NOTE },
  });
  if (existing > 0) return;

  const [service, table, menuItem] = await Promise.all([
    prisma.bookableService.findFirst({ where: { restaurantId }, orderBy: { createdAt: "asc" } }),
    prisma.table.findFirst({ where: { restaurantId }, orderBy: { tableNumber: "asc" } }),
    prisma.menuItem.findFirst({ where: { restaurantId }, orderBy: { createdAt: "asc" } }),
  ]);
  if (!service || !table || !menuItem) return;

  const DAY_MS = 24 * 60 * 60 * 1000;
  const now = new Date();
  const dateKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const entries: Array<{ daysAgo: number; kind: "booking" | "order"; amount: number }> = [
    { daysAgo: 0, kind: "booking", amount: 2500 },
    { daysAgo: 2, kind: "order", amount: 1280 },
    { daysAgo: 8, kind: "order", amount: 2140 },
    { daysAgo: 15, kind: "booking", amount: 4500 },
    { daysAgo: 25, kind: "order", amount: 980 },
    { daysAgo: 45, kind: "booking", amount: 3800 },
    { daysAgo: 80, kind: "order", amount: 3200 },
    { daysAgo: 140, kind: "booking", amount: 5200 },
    { daysAgo: 200, kind: "order", amount: 2600 },
    { daysAgo: 300, kind: "booking", amount: 4100 },
    { daysAgo: 350, kind: "order", amount: 1750 },
  ];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const paidAt = new Date(now.getTime() - entry.daysAgo * DAY_MS);

    if (entry.kind === "booking") {
      const booking = await prisma.booking.create({
        data: {
          restaurantId,
          serviceId: service.id,
          contactName: `Demo Guest ${i + 1}`,
          contactPhone: `98000000${String(i + 1).padStart(2, "0")}`,
          bookingDate: dateKey.format(paidAt),
          startMinutes: 600,
          durationMinutes: service.slotDurationMinutes,
          guests: 2,
          status: "COMPLETED",
          amount: entry.amount,
          paidAt,
          createdAt: paidAt,
          updatedAt: paidAt,
        },
      });

      await prisma.payment.create({
        data: {
          restaurantId,
          type: "BOOKING",
          bookingId: booking.id,
          amount: entry.amount,
          paidAt,
          businessDate: businessDateOf(paidAt),
          createdAt: paidAt,
          note: SEED_REVENUE_NOTE,
        },
      });
      continue;
    }

    const session = await prisma.tableSession.create({
      data: {
        restaurantId,
        tableId: table.id,
        status: "CLOSED",
        customerName: `Demo Table ${i + 1}`,
        startedAt: paidAt,
        closedAt: paidAt,
      },
    });

    const sequence = await prisma.orderSequence.upsert({
      where: { restaurantId },
      create: { restaurantId, lastNumber: 9000 + i },
      update: { lastNumber: { increment: 1 } },
    });

    await prisma.order.create({
      data: {
        orderNumber: sequence.lastNumber,
        restaurantId,
        tableSessionId: session.id,
        tableId: table.id,
        tableNumber: table.tableNumber,
        customerToken: `seed_${i}`,
        status: "COMPLETED",
        statusChangedAt: paidAt,
        subtotal: entry.amount,
        taxAmount: 0,
        serviceChargeAmount: 0,
        total: entry.amount,
        createdAt: paidAt,
        updatedAt: paidAt,
        orderItems: {
          create: [
            {
              menuItemId: menuItem.id,
              menuItemName: menuItem.name,
              quantity: 1,
              unitPrice: entry.amount,
              subtotal: entry.amount,
              status: "SERVED",
              servedQuantity: 1,
            },
          ],
        },
      },
    });

    await prisma.payment.create({
      data: {
        restaurantId,
        type: "ORDER",
        tableSessionId: session.id,
        amount: entry.amount,
        paidAt,
        businessDate: businessDateOf(paidAt),
        createdAt: paidAt,
        note: SEED_REVENUE_NOTE,
      },
    });
  }

  console.log(`Seeded ${entries.length} demo revenue payments across the last year.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
