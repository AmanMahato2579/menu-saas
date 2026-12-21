export type CatalogueDraftType = "PRODUCT" | "PACKAGE" | "EXPERIENCE" | "FACILITY" | "INFORMATION";

export interface CatalogueDraftListing {
  code: string;
  name: string;
  description: string;
  type: CatalogueDraftType;
  specifications: string;
}

export interface CatalogueDraftCategory {
  name: string;
  description: string;
  listings: CatalogueDraftListing[];
}

export interface TenantCatalogueDraft {
  slug: string;
  expectedName: string;
  accountType: "RESTAURANT" | "RESORT" | "BEAUTY_STUDIO" | "GAME_PARLOUR" | "POOL_HOUSE" | "FITNESS_CLUB" | "HANDICRAFT";
  categories: CatalogueDraftCategory[];
}

const review = (details: string) => `VERIFY BEFORE PUBLISH: ${details}`;

export const tenantCatalogueDrafts: TenantCatalogueDraft[] = [
  {
    slug: "qveyra-handicrafts",
    expectedName: "Qveyra Handicrafts",
    accountType: "HANDICRAFT",
    categories: [
      {
        name: "Paper & Stationery",
        description: "Suggested handmade paper and stationery selection.",
        listings: [
          { code: "QVD-HAND-001", name: "Lokta Paper Journal", description: "A hand-finished paper journal suited to gifting, notes, and keepsakes.", type: "PRODUCT", specifications: review("confirm paper source, size, binding, page count, and available designs.") },
          { code: "QVD-HAND-002", name: "Handmade Paper Gift Cards", description: "Decorative handmade cards for personal messages and special occasions.", type: "PRODUCT", specifications: review("confirm card dimensions, pack quantity, paper, and current designs.") },
        ],
      },
      {
        name: "Textiles & Accessories",
        description: "Suggested woven and textile accessories.",
        listings: [
          { code: "QVD-HAND-003", name: "Woven Fabric Scarf", description: "A woven scarf presented as a wearable gift or everyday accessory.", type: "PRODUCT", specifications: review("confirm fabric, measurements, care instructions, colors, and stock.") },
          { code: "QVD-HAND-004", name: "Handwoven Table Runner", description: "A decorative textile accent for dining and living spaces.", type: "PRODUCT", specifications: review("confirm material, dimensions, care instructions, and available patterns.") },
        ],
      },
      {
        name: "Home Décor & Gifts",
        description: "Suggested artisan décor and gift selections.",
        listings: [
          { code: "QVD-HAND-005", name: "Carved Wood Decorative Piece", description: "A handcrafted decorative piece with a traditional-inspired finish.", type: "PRODUCT", specifications: review("confirm material, dimensions, finish, maker attribution, and care.") },
          { code: "QVD-HAND-006", name: "Felted Wool Gift", description: "A small handmade felt item suitable as a cultural keepsake or gift.", type: "PRODUCT", specifications: review("confirm item design, materials, dimensions, and available colors.") },
          { code: "QVD-HAND-007", name: "Artisan Gift Set", description: "A curated selection of handicraft items assembled for gifting.", type: "PACKAGE", specifications: review("list every included item, packaging, customization options, and stock.") },
          { code: "QVD-HAND-008", name: "Traditional Metalwork Souvenir", description: "A decorative metalwork keepsake for visitors and collectors.", type: "PRODUCT", specifications: review("confirm metal/material, dimensions, finish, maker attribution, and care.") },
        ],
      },
    ],
  },
  {
    slug: "qveyra-restaurant",
    expectedName: "Qveyra Restaurant",
    accountType: "RESTAURANT",
    categories: [
      {
        name: "Momo & Starters",
        description: "Suggested dumpling and starter section.",
        listings: [
          { code: "QVD-REST-001", name: "Vegetable Steamed Momo", description: "Steamed dumplings with a vegetable filling, served with a dipping sauce.", type: "PRODUCT", specifications: review("confirm recipe, portion size, accompaniments, allergens, and available variants.") },
          { code: "QVD-REST-002", name: "Chicken Steamed Momo", description: "Steamed dumplings with a chicken filling, served with a dipping sauce.", type: "PRODUCT", specifications: review("confirm recipe, portion size, accompaniments, allergens, and available variants.") },
          { code: "QVD-REST-003", name: "Buff Steamed Momo", description: "Steamed dumplings with a buff filling, served with a dipping sauce.", type: "PRODUCT", specifications: review("confirm recipe, portion size, accompaniments, allergens, and available variants.") },
          { code: "QVD-REST-004", name: "Crispy Chicken Starter", description: "A shareable chicken starter prepared for the table.", type: "PRODUCT", specifications: review("confirm exact dish, portion, ingredients, allergens, and spice options.") },
        ],
      },
      {
        name: "Nepali Meals",
        description: "Suggested traditional meal section.",
        listings: [
          { code: "QVD-REST-005", name: "Vegetarian Dal Bhat Set", description: "A suggested Nepali meal set with rice, lentils, and seasonal accompaniments.", type: "PACKAGE", specifications: review("confirm included sides, refills, portion, dietary details, and allergens.") },
          { code: "QVD-REST-006", name: "Chicken Thali Set", description: "A suggested chicken meal set served with traditional accompaniments.", type: "PACKAGE", specifications: review("confirm included sides, portion, refills, ingredients, and allergens.") },
          { code: "QVD-REST-007", name: "Vegetarian Thali Set", description: "A suggested vegetarian meal set with a selection of accompaniments.", type: "PACKAGE", specifications: review("confirm included sides, portion, refills, ingredients, and allergens.") },
          { code: "QVD-REST-008", name: "Newari Khaja Set", description: "A suggested Newari-inspired tasting set for sharing or a full meal.", type: "PACKAGE", specifications: review("confirm the exact items, portion, dietary options, and allergens.") },
        ],
      },
      {
        name: "Noodles & Rice",
        description: "Suggested wok-cooked mains.",
        listings: [
          { code: "QVD-REST-009", name: "Vegetable Chow Mein", description: "Wok-tossed noodles with vegetables and house seasoning.", type: "PRODUCT", specifications: review("confirm ingredients, portion, allergens, and customization options.") },
          { code: "QVD-REST-010", name: "Chicken Chow Mein", description: "Wok-tossed noodles with chicken and vegetables.", type: "PRODUCT", specifications: review("confirm ingredients, portion, allergens, and customization options.") },
          { code: "QVD-REST-011", name: "Egg Fried Rice", description: "Wok-fried rice with egg and vegetables.", type: "PRODUCT", specifications: review("confirm ingredients, portion, allergens, and customization options.") },
        ],
      },
      {
        name: "Beverages",
        description: "Suggested hot and cold drinks.",
        listings: [
          { code: "QVD-REST-012", name: "Masala Tea", description: "A warming spiced tea served hot.", type: "PRODUCT", specifications: review("confirm serving size, milk options, sweetener, and allergens.") },
          { code: "QVD-REST-013", name: "Fresh Lemon Soda", description: "A refreshing lemon drink served chilled.", type: "PRODUCT", specifications: review("confirm serving size, sweet/salt options, and preparation.") },
          { code: "QVD-REST-014", name: "Mango Lassi", description: "A chilled yogurt-based mango drink.", type: "PRODUCT", specifications: review("confirm serving size, recipe, dairy/allergen details, and seasonal availability.") },
        ],
      },
    ],
  },
  {
    slug: "qveyra-beauty-studio",
    expectedName: "Qveyra Beauty Studio",
    accountType: "BEAUTY_STUDIO",
    categories: [
      {
        name: "Hair",
        description: "Suggested hair-care and styling service catalogue.",
        listings: [
          { code: "QVD-BEAU-001", name: "Haircut & Finish", description: "A haircut consultation followed by a styled finish.", type: "EXPERIENCE", specifications: review("confirm service scope, duration, stylist availability, hair-length pricing, and booking rules.") },
          { code: "QVD-BEAU-002", name: "Wash & Blow-Dry", description: "A hair wash followed by a blow-dry and finish.", type: "EXPERIENCE", specifications: review("confirm duration, hair-length options, products, and stylist availability.") },
          { code: "QVD-BEAU-003", name: "Occasion Hairstyling", description: "A hairstyle appointment for celebrations and special occasions.", type: "EXPERIENCE", specifications: review("confirm styles, duration, preparation requirements, and event availability.") },
          { code: "QVD-BEAU-004", name: "Hair Colour Consultation", description: "A consultation to discuss colour goals and suitable services.", type: "EXPERIENCE", specifications: review("confirm consultation duration, patch-test policy, and whether colour is priced separately.") },
        ],
      },
      {
        name: "Skin & Makeup",
        description: "Suggested skincare and makeup services.",
        listings: [
          { code: "QVD-BEAU-005", name: "Facial Treatment", description: "A facial appointment selected to suit the customer's stated needs.", type: "EXPERIENCE", specifications: review("confirm treatment options, duration, products, suitability notes, and specialist.") },
          { code: "QVD-BEAU-006", name: "Event Makeup", description: "Makeup application for an event or special occasion.", type: "EXPERIENCE", specifications: review("confirm duration, included products, travel policy, and event availability.") },
        ],
      },
      {
        name: "Nails & Grooming",
        description: "Suggested nail-care and grooming services.",
        listings: [
          { code: "QVD-BEAU-007", name: "Manicure", description: "A nail-care appointment with a clean, finished look.", type: "EXPERIENCE", specifications: review("confirm included steps, duration, polish options, and specialist availability.") },
          { code: "QVD-BEAU-008", name: "Pedicure", description: "A foot and nail-care appointment with a finished look.", type: "EXPERIENCE", specifications: review("confirm included steps, duration, polish options, and specialist availability.") },
        ],
      },
    ],
  },
  {
    slug: "qveyra-resort",
    expectedName: "Qveyra Resort",
    accountType: "RESORT",
    categories: [
      {
        name: "Rooms & Stays",
        description: "Suggested accommodation catalogue; actual inventory must be confirmed.",
        listings: [
          { code: "QVD-RESO-001", name: "Standard Room Stay", description: "A suggested room listing for guests planning an overnight stay.", type: "PACKAGE", specifications: review("confirm room count, bed setup, occupancy, inclusions, check-in/out times, and seasonal rate.") },
          { code: "QVD-RESO-002", name: "Deluxe Room Stay", description: "A suggested upgraded room listing for a comfortable resort stay.", type: "PACKAGE", specifications: review("confirm room features, bed setup, occupancy, inclusions, check-in/out, and rate.") },
          { code: "QVD-RESO-003", name: "Family Stay", description: "A suggested accommodation option for families travelling together.", type: "PACKAGE", specifications: review("confirm room configuration, child policy, maximum occupancy, inclusions, and rate.") },
          { code: "QVD-RESO-004", name: "Couple Stay Package", description: "A suggested stay package for two guests.", type: "PACKAGE", specifications: review("confirm room type, package inclusions, occupancy, dates, and rate.") },
        ],
      },
      {
        name: "Resort Experiences",
        description: "Suggested add-ons and experiences to verify with the resort.",
        listings: [
          { code: "QVD-RESO-005", name: "Breakfast Add-On", description: "A suggested breakfast option for overnight guests.", type: "PACKAGE", specifications: review("confirm menu/meal format, guest eligibility, serving hours, and price.") },
          { code: "QVD-RESO-006", name: "Day-Use Stay", description: "A suggested daytime resort access or stay option.", type: "EXPERIENCE", specifications: review("confirm access areas, hours, capacity, inclusions, and date-specific rate.") },
          { code: "QVD-RESO-007", name: "Group Stay Package", description: "A suggested accommodation package for groups travelling together.", type: "PACKAGE", specifications: review("confirm minimum group size, room inventory, meals, inclusions, and rate.") },
          { code: "QVD-RESO-008", name: "Local Experience Add-On", description: "A suggested local experience to complement a resort stay.", type: "EXPERIENCE", specifications: review("confirm the actual activity, operator, schedule, safety details, and price.") },
        ],
      },
    ],
  },
  {
    slug: "qveyra-game-parlour",
    expectedName: "Qveyra Game parlour",
    accountType: "GAME_PARLOUR",
    categories: [
      {
        name: "Gaming Sessions",
        description: "Suggested sessions; confirm equipment and platforms before offering.",
        listings: [
          { code: "QVD-GAME-001", name: "Console Gaming Session", description: "A suggested timed console gaming session for individuals or a group.", type: "EXPERIENCE", specifications: review("confirm available consoles/games, session length, player limit, and rate.") },
          { code: "QVD-GAME-002", name: "PC Gaming Session", description: "A suggested timed PC gaming session.", type: "EXPERIENCE", specifications: review("confirm PC count/specification, games, session length, and rate.") },
          { code: "QVD-GAME-003", name: "Group Gaming Package", description: "A suggested group session for friends or small events.", type: "PACKAGE", specifications: review("confirm included equipment, group size, duration, booking rules, and rate.") },
          { code: "QVD-GAME-004", name: "Tournament Entry", description: "A suggested listing for a scheduled gaming tournament.", type: "EXPERIENCE", specifications: review("confirm game, dates, format, eligibility, capacity, prizes, and entry terms.") },
        ],
      },
      {
        name: "Social Play",
        description: "Suggested group and casual-play options.",
        listings: [
          { code: "QVD-GAME-005", name: "Board Game Table Session", description: "A suggested reserved session for casual tabletop play.", type: "EXPERIENCE", specifications: review("confirm board-game library, group size, duration, and table reservation rules.") },
          { code: "QVD-GAME-006", name: "Birthday Gaming Package", description: "A suggested celebration package centred around games and shared play.", type: "PACKAGE", specifications: review("confirm duration, guest limit, included equipment, food options, and terms.") },
        ],
      },
    ],
  },
  {
    slug: "qveyra-poolhouse",
    expectedName: "Qveyra Poolhouse",
    accountType: "POOL_HOUSE",
    categories: [
      {
        name: "Pool Table Sessions",
        description: "Suggested pool sessions; verify tables, durations, and rates.",
        listings: [
          { code: "QVD-POOL-001", name: "Pool Table Session", description: "A suggested reservation for a pool table session.", type: "EXPERIENCE", specifications: review("confirm table availability, session duration, player limit, and hourly rate.") },
          { code: "QVD-POOL-002", name: "Extended Pool Session", description: "A suggested longer session for guests who want additional playing time.", type: "PACKAGE", specifications: review("confirm duration, table rules, included time, and rate.") },
          { code: "QVD-POOL-003", name: "Group Pool Session", description: "A suggested group booking for casual pool play.", type: "PACKAGE", specifications: review("confirm group size, number of tables, duration, and rate.") },
        ],
      },
      {
        name: "Practice & Events",
        description: "Suggested practice and event listings.",
        listings: [
          { code: "QVD-POOL-004", name: "Practice Table Reservation", description: "A suggested reservation for individual or small-group practice.", type: "EXPERIENCE", specifications: review("confirm availability, session length, equipment, and rate.") },
          { code: "QVD-POOL-005", name: "Pool Event Booking", description: "A suggested option for a friendly match or private pool event.", type: "PACKAGE", specifications: review("confirm event format, participant limit, schedule, table allocation, and terms.") },
          { code: "QVD-POOL-006", name: "Beginner Pool Session", description: "A suggested introductory session for guests new to pool.", type: "EXPERIENCE", specifications: review("confirm whether coaching is offered, instructor, duration, and price.") },
        ],
      },
    ],
  },
  {
    slug: "qveyra-fitness-club",
    expectedName: "Qveyra Fitness Club",
    accountType: "FITNESS_CLUB",
    categories: [
      {
        name: "Memberships",
        description: "Suggested membership options; verify access and membership terms.",
        listings: [
          { code: "QVD-FIT-001", name: "Monthly Fitness Membership", description: "A suggested recurring membership listing for club access.", type: "PACKAGE", specifications: review("confirm access hours, facilities, membership term, joining fee, and cancellation rules.") },
          { code: "QVD-FIT-002", name: "Day Pass", description: "A suggested single-day access option for prospective or visiting members.", type: "PACKAGE", specifications: review("confirm access areas, hours, eligibility, and day-pass rate.") },
          { code: "QVD-FIT-003", name: "Introductory Fitness Assessment", description: "A suggested introductory meeting to discuss goals and suitable training.", type: "EXPERIENCE", specifications: review("confirm assessment scope, duration, staff member, and whether it is complimentary.") },
        ],
      },
      {
        name: "Training & Classes",
        description: "Suggested fitness sessions; verify schedule and coaching details.",
        listings: [
          { code: "QVD-FIT-004", name: "Personal Training Session", description: "A suggested one-to-one coaching session tailored to a member's goals.", type: "EXPERIENCE", specifications: review("confirm coach, session duration, prerequisites, and rate.") },
          { code: "QVD-FIT-005", name: "Small-Group Training", description: "A suggested coached session for a small group.", type: "EXPERIENCE", specifications: review("confirm class size, coach, duration, schedule, and rate.") },
          { code: "QVD-FIT-006", name: "Yoga Class", description: "A suggested instructor-led yoga class for club members or visitors.", type: "EXPERIENCE", specifications: review("confirm instructor, level, schedule, capacity, equipment, and rate.") },
          { code: "QVD-FIT-007", name: "Strength Training Session", description: "A suggested coached strength-training session.", type: "EXPERIENCE", specifications: review("confirm coach, level, duration, prerequisites, and rate.") },
          { code: "QVD-FIT-008", name: "Group Fitness Class", description: "A suggested group class for general fitness and conditioning.", type: "EXPERIENCE", specifications: review("confirm class format, coach, schedule, capacity, and rate.") },
        ],
      },
    ],
  },
];
