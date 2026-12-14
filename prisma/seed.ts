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
  await seedBookingOnlyDemo();
}

const SEED_REVENUE_NOTE = "seed:revenue:v1";
const BOOKINGS_ONLY_PLAN_ID = "BOOKINGS_ONLY";
const BOOKING_SEED_NOTE = "seed:bookings-only:v1";

/**
 * Booking-only demo account: a resort-style venue whose plan grants bookings
 * (and membership pricing) but none of the dine-in/menu features. Signing in as
 * this owner lands on the dedicated /bookings-admin workspace.
 */
async function seedBookingOnlyDemo() {
  const email = "bookings@demo.com";
  const password = "Booking123!";
  const slug = "himalayan-retreat";

  await prisma.plan.upsert({
    where: { id: BOOKINGS_ONLY_PLAN_ID },
    create: {
      id: BOOKINGS_ONLY_PLAN_ID,
      name: "Bookings Only",
      description: "Reservations, services and membership pricing — no menu, tables or ordering.",
      priceMonthly: 2999,
      priceYearly: 29999,
      featureKeys: JSON.stringify(["bookings", "membership_plans"]),
      limitKeys: JSON.stringify({ qrTables: 0 }),
      sortOrder: 10,
      isVisible: true,
      isActive: true,
    },
    update: {},
  });

  const existing = await prisma.restaurant.findUnique({ where: { slug } });
  if (existing) return;

  const passwordHash = await bcrypt.hash(password, 10);

  const restaurant = await prisma.restaurant.create({
    data: {
      name: "Himalayan Retreat",
      slug,
      accountType: "RESORT",
      description: "Mountain resort with a pool, spa, rooftop lounge and guided treks.",
      address: "Lakeside, Pokhara",
      phone: "9801234567",
      openingHours: "6:00 AM – 10:00 PM",
      currency: "Rs.",
      language: "EN",
      isActive: true,
      bookingsEnabled: true,
      brandColor: "emerald",
      plan: BOOKINGS_ONLY_PLAN_ID,
      subscriptionStatus: "ACTIVE",
      subscriptionStart: new Date(),
      neverExpires: true,
      autoOff: true,
    },
  });

  await prisma.user.create({
    data: {
      email,
      name: "Himalayan Retreat Manager",
      passwordHash,
      role: "RESTAURANT_ADMIN",
      restaurantId: restaurant.id,
    },
  });

  const serviceSeeds: Array<{
    name: string;
    type: "ROOM" | "POOL" | "TABLE_GAME" | "ADVENTURE" | "OTHER";
    description: string;
    price: number;
    capacity: number;
    venueCount: number;
    slotDurationMinutes: number;
    openingMinutes: number;
    closingMinutes: number;
    plans: Array<{ name: string; durationMinutes: number; price: number }>;
  }> = [
    {
      name: "Infinity Pool",
      type: "POOL",
      description: "Heated infinity pool overlooking the Annapurna range.",
      price: 500,
      capacity: 20,
      venueCount: 2,
      slotDurationMinutes: 60,
      openingMinutes: 360,
      closingMinutes: 1200,
      plans: [
        { name: "Hourly Pass", durationMinutes: 60, price: 500 },
        { name: "Day Pass", durationMinutes: 480, price: 1500 },
        { name: "Monthly Membership", durationMinutes: 43200, price: 12000 },
      ],
    },
    {
      name: "Pool House",
      type: "ROOM",
      description: "Private poolside house with two bedrooms and a plunge pool.",
      price: 3500,
      capacity: 4,
      venueCount: 3,
      slotDurationMinutes: 240,
      openingMinutes: 480,
      closingMinutes: 1320,
      plans: [
        { name: "Half Day", durationMinutes: 240, price: 3500 },
        { name: "Full Day", durationMinutes: 480, price: 6000 },
      ],
    },
    {
      name: "Rooftop Lounge",
      type: "OTHER",
      description: "Sunset deck with fire pits and panoramic mountain views.",
      price: 2000,
      capacity: 8,
      venueCount: 4,
      slotDurationMinutes: 120,
      openingMinutes: 960,
      closingMinutes: 1380,
      plans: [
        { name: "Sunset Table", durationMinutes: 120, price: 2000 },
        { name: "Private Deck", durationMinutes: 240, price: 5000 },
      ],
    },
    {
      name: "Spa & Sauna",
      type: "OTHER",
      description: "Steam room, sauna and traditional Nepali massage.",
      price: 1200,
      capacity: 2,
      venueCount: 3,
      slotDurationMinutes: 60,
      openingMinutes: 540,
      closingMinutes: 1260,
      plans: [
        { name: "Sauna Session", durationMinutes: 60, price: 1200 },
        { name: "Spa Ritual", durationMinutes: 120, price: 2800 },
      ],
    },
    {
      name: "Sunrise Trek",
      type: "ADVENTURE",
      description: "Guided dawn hike to the ridge viewpoint with breakfast.",
      price: 2500,
      capacity: 10,
      venueCount: 1,
      slotDurationMinutes: 300,
      openingMinutes: 300,
      closingMinutes: 600,
      plans: [{ name: "Guided Trek", durationMinutes: 300, price: 2500 }],
    },
    {
      name: "Billiards Room",
      type: "TABLE_GAME",
      description: "Full-size snooker table with lounge seating.",
      price: 400,
      capacity: 4,
      venueCount: 2,
      slotDurationMinutes: 60,
      openingMinutes: 600,
      closingMinutes: 1320,
      plans: [{ name: "Hourly Table", durationMinutes: 60, price: 400 }],
    },
  ];

  const services = [];
  for (let i = 0; i < serviceSeeds.length; i++) {
    const seed = serviceSeeds[i];
    const service = await prisma.bookableService.create({
      data: {
        restaurantId: restaurant.id,
        name: seed.name,
        type: seed.type,
        description: seed.description,
        price: seed.price,
        capacity: seed.capacity,
        venueCount: seed.venueCount,
        slotDurationMinutes: seed.slotDurationMinutes,
        openingMinutes: seed.openingMinutes,
        closingMinutes: seed.closingMinutes,
        isBookable: true,
        isActive: true,
        sortOrder: i,
        plans: {
          create: seed.plans.map((plan, planIndex) => ({
            name: plan.name,
            durationMinutes: plan.durationMinutes,
            price: plan.price,
            sortOrder: planIndex,
            isActive: true,
          })),
        },
      },
      include: { plans: { orderBy: { sortOrder: "asc" } } },
    });
    services.push(service);
  }

  const dayKey = (offset: number) => {
    const date = new Date(Date.now() + offset * 24 * 60 * 60 * 1000);
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kathmandu",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);
  };

  const bookingSeeds: Array<{
    serviceIndex: number;
    planIndex: number;
    name: string;
    phone: string;
    dateOffset: number;
    startMinutes: number;
    guests: number;
    status: "PENDING" | "ACCEPTED" | "COMPLETED";
  }> = [
    { serviceIndex: 0, planIndex: 1, name: "Anisha Gurung", phone: "9846001122", dateOffset: 0, startMinutes: 420, guests: 2, status: "COMPLETED" },
    { serviceIndex: 1, planIndex: 0, name: "Rajan Shrestha", phone: "9851002233", dateOffset: 0, startMinutes: 540, guests: 4, status: "ACCEPTED" },
    { serviceIndex: 2, planIndex: 0, name: "Meera Thapa", phone: "9808003344", dateOffset: 0, startMinutes: 1020, guests: 6, status: "PENDING" },
    { serviceIndex: 3, planIndex: 1, name: "David Miller", phone: "9812004455", dateOffset: 0, startMinutes: 720, guests: 2, status: "COMPLETED" },
    { serviceIndex: 5, planIndex: 0, name: "Sneha Karki", phone: "9843005566", dateOffset: 0, startMinutes: 1140, guests: 4, status: "PENDING" },
    { serviceIndex: 4, planIndex: 0, name: "Bikash Lama", phone: "9861006677", dateOffset: 1, startMinutes: 330, guests: 3, status: "ACCEPTED" },
    { serviceIndex: 0, planIndex: 0, name: "Priya Adhikari", phone: "9818007788", dateOffset: 1, startMinutes: 600, guests: 2, status: "PENDING" },
    { serviceIndex: 1, planIndex: 1, name: "Chris Bennett", phone: "9801008899", dateOffset: 2, startMinutes: 480, guests: 4, status: "ACCEPTED" },
    { serviceIndex: 2, planIndex: 1, name: "Sabina Rai", phone: "9845009900", dateOffset: 3, startMinutes: 960, guests: 8, status: "PENDING" },
  ];

  for (const seed of bookingSeeds) {
    const service = services[seed.serviceIndex];
    const plan = service.plans[seed.planIndex] ?? null;
    const isCompleted = seed.status === "COMPLETED";
    const paidAt = new Date();
    const booking = await prisma.booking.create({
      data: {
        restaurantId: restaurant.id,
        serviceId: service.id,
        contactName: seed.name,
        contactPhone: seed.phone,
        bookingDate: dayKey(seed.dateOffset),
        startMinutes: seed.startMinutes,
        durationMinutes: plan?.durationMinutes ?? service.slotDurationMinutes,
        guests: seed.guests,
        status: seed.status,
        planId: plan?.id ?? null,
        planName: plan?.name ?? null,
        amount: plan ? plan.price : service.price,
        paidAt: isCompleted ? paidAt : null,
      },
    });

    if (isCompleted) {
      await prisma.payment.create({
        data: {
          restaurantId: restaurant.id,
          type: "BOOKING",
          bookingId: booking.id,
          amount: booking.amount ?? service.price,
          method: "CASH",
          paidAt,
          businessDate: businessDateOf(paidAt),
          note: BOOKING_SEED_NOTE,
        },
      });
    }
  }

  await prisma.notification.createMany({
    data: [
      {
        restaurantId: restaurant.id,
        type: "NEW_BOOKING",
        title: "New booking request",
        message: "Meera Thapa requested Rooftop Lounge for 6 guests.",
        link: "/bookings-admin/bookings",
      },
      {
        restaurantId: restaurant.id,
        type: "NEW_BOOKING",
        title: "New booking request",
        message: "Sneha Karki requested Billiards Room for 4 guests.",
        link: "/bookings-admin/bookings",
      },
    ],
  });

  console.log(`Created booking-only demo: ${email} / ${password} (${slug})`);
}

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
