-- Revenue ledger: record money when a table session is checked out or a
-- booking is marked completed/paid.

-- When a booking was paid. Revenue reporting uses this timestamp.
ALTER TABLE "Booking" ADD COLUMN "paidAt" TIMESTAMP(3);

CREATE TYPE "PaymentType" AS ENUM ('ORDER', 'BOOKING');
CREATE TYPE "PaymentMethod" AS ENUM ('CASH', 'CARD', 'ONLINE', 'OTHER');

CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "type" "PaymentType" NOT NULL,
    "tableSessionId" TEXT,
    "bookingId" TEXT,
    "amount" DECIMAL(10,2) NOT NULL,
    "method" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "note" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Payment_tableSessionId_key" ON "Payment"("tableSessionId");
CREATE UNIQUE INDEX "Payment_bookingId_key" ON "Payment"("bookingId");
CREATE INDEX "Payment_restaurantId_paidAt_idx" ON "Payment"("restaurantId", "paidAt");
CREATE INDEX "Payment_restaurantId_type_paidAt_idx" ON "Payment"("restaurantId", "type", "paidAt");

ALTER TABLE "Payment"
    ADD CONSTRAINT "Payment_restaurantId_fkey"
    FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment"
    ADD CONSTRAINT "Payment_tableSessionId_fkey"
    FOREIGN KEY ("tableSessionId") REFERENCES "TableSession"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Payment"
    ADD CONSTRAINT "Payment_bookingId_fkey"
    FOREIGN KEY ("bookingId") REFERENCES "Booking"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill bookings that were already completed before this migration. Their
-- completion time is the closest available proxy for the payment time.
UPDATE "Booking"
SET "paidAt" = "updatedAt"
WHERE "status" = 'COMPLETED' AND "paidAt" IS NULL;

INSERT INTO "Payment" ("id", "restaurantId", "type", "bookingId", "amount", "paidAt", "createdAt")
SELECT
    'bkpay_' || b."id",
    b."restaurantId",
    'BOOKING',
    b."id",
    b."amount",
    b."paidAt",
    b."updatedAt"
FROM "Booking" b
WHERE b."status" = 'COMPLETED' AND b."amount" IS NOT NULL
ON CONFLICT ("bookingId") DO NOTHING;
