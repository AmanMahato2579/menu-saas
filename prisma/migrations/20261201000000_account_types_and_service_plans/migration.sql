-- Account types (resort vs restaurant), read-only services, and per-service
-- membership / duration plans (hourly, monthly, 6-month, ...).

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('RESTAURANT', 'RESORT');

-- AlterTable
ALTER TABLE "Restaurant" ADD COLUMN "accountType" "AccountType" NOT NULL DEFAULT 'RESTAURANT';

-- AlterTable: services can be displayed read-only (information only).
ALTER TABLE "BookableService" ADD COLUMN "isBookable" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: record the chosen membership plan on a booking.
ALTER TABLE "Booking"
  ADD COLUMN "planId" TEXT,
  ADD COLUMN "planName" TEXT,
  ADD COLUMN "amount" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "BookableServicePlan" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookableServicePlan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookableServicePlan_serviceId_idx" ON "BookableServicePlan"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "BookableServicePlan_serviceId_name_key" ON "BookableServicePlan"("serviceId", "name");

-- AddForeignKey
ALTER TABLE "BookableServicePlan" ADD CONSTRAINT "BookableServicePlan_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "BookableService"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_planId_fkey" FOREIGN KEY ("planId") REFERENCES "BookableServicePlan"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Seed the account-template plans. Safe to re-run: never overwrites admin edits.
INSERT INTO "Plan" ("id", "name", "description", "featureKeys", "limitKeys", "sortOrder", "isVisible", "isActive", "createdAt", "updatedAt")
VALUES
  (
    'RESORT',
    'Resort',
    'View-only food menu and a static services catalogue (rooms, pool). Guests can browse but not book online.',
    '["restaurant_profile","digital_menu","menu_management","qr_tables","bookings"]',
    '{"qrTables":10}',
    40,
    true,
    true,
    NOW(),
    NOW()
  ),
  (
    'POOL_HOUSE',
    'Pool House',
    'View-only food menu plus hourly game bookings and swimming-pool memberships (hourly, monthly, 6 months).',
    '["restaurant_profile","digital_menu","menu_management","qr_tables","bookings","membership_plans"]',
    '{"qrTables":10}',
    50,
    true,
    true,
    NOW(),
    NOW()
  )
ON CONFLICT ("id") DO NOTHING;
