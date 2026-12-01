import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Mirrors the plan catalog seeded by the 20260920000000 migration so that a
// `prisma db push` environment (no migrations) still has working plan rows.
// The runtime falls back to built-in defaults when a row is missing anyway.
const DEFAULT_PLANS = [
  {
    id: "BRONZE",
    name: "Bronze",
    description: "Digital menu & restaurant profile. View-only — no ordering.",
    featureKeys: '["restaurant_profile","digital_menu","menu_management","qr_tables"]',
    limitKeys: '{"qrTables":10}',
    sortOrder: 10,
  },
  {
    id: "SILVER",
    name: "Silver",
    description: "Everything in Bronze, plus full QR ordering, table ordering and order management.",
    featureKeys: '["restaurant_profile","digital_menu","menu_management","qr_tables","ordering","table_ordering","order_management","kitchen_workflow","order_history"]',
    limitKeys: '{"qrTables":20}',
    sortOrder: 20,
  },
  {
    id: "STAR",
    name: "Star",
    description: "Founding customer. Access to ALL current and future MenuQR features.",
    featureKeys: '["ALL_CURRENT_FEATURES"]',
    limitKeys: '{"qrTables":50}',
    sortOrder: 30,
  },
  {
    id: "RESORT",
    name: "Resort",
    description: "View-only food menu and a static services catalogue (rooms, pool). Guests can browse but not book online.",
    featureKeys: '["restaurant_profile","digital_menu","menu_management","qr_tables","bookings"]',
    limitKeys: '{"qrTables":10}',
    sortOrder: 40,
  },
  {
    id: "POOL_HOUSE",
    name: "Pool House",
    description: "View-only food menu plus hourly game bookings and swimming-pool memberships (hourly, monthly, 6 months).",
    featureKeys: '["restaurant_profile","digital_menu","menu_management","qr_tables","bookings","membership_plans"]',
    limitKeys: '{"qrTables":10}',
    sortOrder: 50,
  },
];

type SeedServiceType = "ROOM" | "POOL" | "TABLE_GAME" | "ADVENTURE" | "OTHER";

interface SeedPlan {
  name: string;
  durationMinutes: number;
  price: number;
}

interface SeedService {
  name: string;
  type: SeedServiceType;
  description?: string;
  price: number;
  capacity?: number;
  venueCount?: number;
  slotDurationMinutes?: number;
  openingMinutes?: number;
  closingMinutes?: number;
  isBookable?: boolean;
  plans?: SeedPlan[];
}

interface SeedMenuItem {
  category: string;
  name: string;
  price: number;
  description?: string;
}

interface SeedAccount {
  slug: string;
  name: string;
  description: string;
  ownerEmail: string;
  ownerName: string;
  accountType: "RESTAURANT" | "RESORT";
  plan: string;
  bookingsEnabled: boolean;
  tableCount: number;
  menu: SeedMenuItem[];
  services: SeedService[];
}

async function ensureAccount(account: SeedAccount) {
  let restaurant = await prisma.restaurant.findUnique({ where: { slug: account.slug } });

  if (!restaurant) {
    restaurant = await prisma.restaurant.create({
      data: {
        name: account.name,
        slug: account.slug,
        description: account.description,
        currency: "Rs.",
        isActive: true,
        accountType: account.accountType,
        plan: account.plan,
        bookingsEnabled: account.bookingsEnabled,
        subscriptionStatus: "ACTIVE",
        subscriptionStart: new Date(),
        neverExpires: true,
        autoOff: true,
      },
    });

    const passwordHash = await bcrypt.hash("Owner123!", 10);
    await prisma.user.create({
      data: {
        email: account.ownerEmail,
        name: account.ownerName,
        passwordHash,
        role: "RESTAURANT_ADMIN",
        restaurantId: restaurant.id,
      },
    });

    await prisma.table.createMany({
      data: Array.from({ length: account.tableCount }).map((_, i) => ({
        restaurantId: restaurant!.id,
        tableNumber: i + 1,
        qrToken: `${account.slug}-table-${i + 1}`,
      })),
    });

    console.log(`Created ${account.accountType.toLowerCase()} account: ${account.slug} (${account.ownerEmail} / Owner123!)`);
  }

  const categoryCount = await prisma.category.count({ where: { restaurantId: restaurant.id } });
  if (categoryCount === 0) {
    const categories = new Map<string, string>();
    for (const item of account.menu) {
      let categoryId = categories.get(item.category);
      if (!categoryId) {
        const category = await prisma.category.create({
          data: { restaurantId: restaurant.id, name: item.category },
        });
        categoryId = category.id;
        categories.set(item.category, categoryId);
      }
      await prisma.menuItem.create({
        data: {
          restaurantId: restaurant.id,
          categoryId,
          name: item.name,
          description: item.description,
          price: item.price,
        },
      });
    }
  }

  const serviceCount = await prisma.bookableService.count({ where: { restaurantId: restaurant.id } });
  if (serviceCount === 0) {
    for (const service of account.services) {
      const created = await prisma.bookableService.create({
        data: {
          restaurantId: restaurant.id,
          name: service.name,
          type: service.type,
          description: service.description,
          price: service.price,
          capacity: service.capacity ?? 2,
          venueCount: service.venueCount ?? 1,
          slotDurationMinutes: service.slotDurationMinutes ?? 60,
          openingMinutes: service.openingMinutes ?? 480,
          closingMinutes: service.closingMinutes ?? 1380,
          isBookable: service.isBookable ?? true,
        },
      });

      if (service.plans?.length) {
        await prisma.bookableServicePlan.createMany({
          data: service.plans.map((plan, index) => ({
            serviceId: created.id,
            name: plan.name,
            durationMinutes: plan.durationMinutes,
            price: plan.price,
            sortOrder: index,
          })),
        });
      }
    }
  }

  return restaurant;
}

async function main() {
  for (const plan of DEFAULT_PLANS) {
    await prisma.plan.upsert({
      where: { id: plan.id },
      update: { isVisible: true, isActive: true },
      create: { ...plan, isVisible: true, isActive: true },
    });
  }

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
        venueCount: 2,
        slotDurationMinutes: 60,
        openingMinutes: 600,
        closingMinutes: 1380,
      },
    });
  }

  // ── Account template 1: Resort (static / read-only) ────────────────────────
  // 5 QR tables, a view-only food menu, 5 rooms and a swimming pool that guests
  // can browse but cannot book online (every service is isBookable: false).
  await ensureAccount({
    slug: "sunrise-resort",
    name: "Sunrise Mountain Resort",
    description: "Himalayan views, home-style meals and unhurried stays.",
    ownerEmail: "resort@demo.com",
    ownerName: "Resort Manager",
    accountType: "RESORT",
    plan: "RESORT",
    bookingsEnabled: true,
    tableCount: 5,
    menu: [
      { category: "Breakfast", name: "Aloo Paratha Set", price: 250, description: "Served with curd and pickles" },
      { category: "Breakfast", name: "Masala Omelette", price: 200 },
      { category: "Mains", name: "Dal Bhat Tarkari", price: 450, description: "Traditional Nepali thali" },
      { category: "Mains", name: "Grilled Trout", price: 650 },
      { category: "Drinks", name: "Masala Tea", price: 80 },
    ],
    services: [
      { name: "Deluxe Room", type: "ROOM", description: "Mountain-view room with breakfast", price: 4500, capacity: 2, slotDurationMinutes: 1440, openingMinutes: 0, closingMinutes: 1440, isBookable: false },
      { name: "Standard Room", type: "ROOM", description: "Cosy room for two", price: 3200, capacity: 2, slotDurationMinutes: 1440, openingMinutes: 0, closingMinutes: 1440, isBookable: false },
      { name: "Family Room", type: "ROOM", description: "Two-bed family room", price: 5500, capacity: 4, slotDurationMinutes: 1440, openingMinutes: 0, closingMinutes: 1440, isBookable: false },
      { name: "Suite", type: "ROOM", description: "Premium suite with balcony", price: 7500, capacity: 2, slotDurationMinutes: 1440, openingMinutes: 0, closingMinutes: 1440, isBookable: false },
      { name: "Garden Cottage", type: "ROOM", description: "Private cottage in the garden", price: 9000, capacity: 3, slotDurationMinutes: 1440, openingMinutes: 0, closingMinutes: 1440, isBookable: false },
      { name: "Swimming Pool", type: "POOL", description: "Open 06:00–20:00 for in-house guests", price: 500, capacity: 20, slotDurationMinutes: 60, openingMinutes: 360, closingMinutes: 1200, isBookable: false },
    ],
  });

  // ── Account template 2: Restaurant + pool house (bookable) ─────────────────
  // 5 QR tables with a view-only menu, two 8-ball tables, two snooker tables
  // (hourly bookings) and a swimming pool with hourly / monthly / 6-month plans.
  await ensureAccount({
    slug: "lakeside-pool-house",
    name: "Lakeside Pool House",
    description: "Pool, snooker and a simple lakeside kitchen.",
    ownerEmail: "poolhouse@demo.com",
    ownerName: "Pool House Manager",
    accountType: "RESTAURANT",
    plan: "POOL_HOUSE",
    bookingsEnabled: true,
    tableCount: 5,
    menu: [
      { category: "Snacks", name: "Chicken Momo", price: 220 },
      { category: "Snacks", name: "Veg Chowmein", price: 180 },
      { category: "Snacks", name: "French Fries", price: 150 },
      { category: "Mains", name: "Chicken Sekuwa", price: 420 },
      { category: "Drinks", name: "Lemon Iced Tea", price: 120 },
    ],
    services: [
      { name: "8-Ball Pool Table 1", type: "TABLE_GAME", description: "Hourly 8-ball pool table", price: 300, capacity: 4, venueCount: 1, slotDurationMinutes: 60, openingMinutes: 600, closingMinutes: 1380 },
      { name: "8-Ball Pool Table 2", type: "TABLE_GAME", description: "Hourly 8-ball pool table", price: 300, capacity: 4, venueCount: 1, slotDurationMinutes: 60, openingMinutes: 600, closingMinutes: 1380 },
      { name: "Snooker Table 1", type: "TABLE_GAME", description: "Full-size snooker table, hourly", price: 400, capacity: 4, venueCount: 1, slotDurationMinutes: 60, openingMinutes: 600, closingMinutes: 1380 },
      { name: "Snooker Table 2", type: "TABLE_GAME", description: "Full-size snooker table, hourly", price: 400, capacity: 4, venueCount: 1, slotDurationMinutes: 60, openingMinutes: 600, closingMinutes: 1380 },
      {
        name: "Swimming Pool",
        type: "POOL",
        description: "Pay per hour or join a monthly / 6-month membership",
        price: 200,
        capacity: 30,
        venueCount: 1,
        slotDurationMinutes: 60,
        openingMinutes: 360,
        closingMinutes: 1200,
        plans: [
          { name: "Hourly", durationMinutes: 60, price: 200 },
          { name: "Monthly", durationMinutes: 43200, price: 3000 },
          { name: "6 Months", durationMinutes: 259200, price: 15000 },
        ],
      },
    ],
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
