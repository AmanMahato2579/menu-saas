-- Table transfers: move / swap / merge dining sessions between tables.

-- Keep the table a historical order was actually placed at. `TableSession`
-- follows the guests, so without this snapshot a moved session would make all
-- past orders look like they happened at the new table.
ALTER TABLE "Order" ADD COLUMN "tableId" TEXT;
ALTER TABLE "Order" ADD COLUMN "tableNumber" INTEGER;
CREATE INDEX "Order_tableId_idx" ON "Order"("tableId");

UPDATE "Order" o
SET "tableId" = s."tableId",
    "tableNumber" = t."tableNumber"
FROM "TableSession" s
JOIN "Table" t ON t."id" = s."tableId"
WHERE o."tableSessionId" = s."id";

-- Notification kind for table moves, swaps and merges.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'TABLE_TRANSFER';

CREATE TYPE "TableTransferType" AS ENUM ('MOVE', 'SWAP', 'MERGE');

CREATE TABLE "TableTransfer" (
    "id" TEXT NOT NULL,
    "restaurantId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "fromTableId" TEXT NOT NULL,
    "toTableId" TEXT NOT NULL,
    "type" "TableTransferType" NOT NULL DEFAULT 'MOVE',
    "movedByUserId" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TableTransfer_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "TableTransfer_restaurantId_createdAt_idx" ON "TableTransfer"("restaurantId", "createdAt");
CREATE INDEX "TableTransfer_sessionId_idx" ON "TableTransfer"("sessionId");
CREATE INDEX "TableTransfer_fromTableId_idx" ON "TableTransfer"("fromTableId");
CREATE INDEX "TableTransfer_toTableId_idx" ON "TableTransfer"("toTableId");

ALTER TABLE "TableTransfer"
    ADD CONSTRAINT "TableTransfer_restaurantId_fkey"
    FOREIGN KEY ("restaurantId") REFERENCES "Restaurant"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TableTransfer"
    ADD CONSTRAINT "TableTransfer_sessionId_fkey"
    FOREIGN KEY ("sessionId") REFERENCES "TableSession"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TableTransfer"
    ADD CONSTRAINT "TableTransfer_fromTableId_fkey"
    FOREIGN KEY ("fromTableId") REFERENCES "Table"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "TableTransfer"
    ADD CONSTRAINT "TableTransfer_toTableId_fkey"
    FOREIGN KEY ("toTableId") REFERENCES "Table"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

-- Database-level guarantee that a table can never host two active bills.
-- Application code also locks the table row, but this closes the race for good.
CREATE UNIQUE INDEX "TableSession_one_active_per_table"
    ON "TableSession"("tableId")
    WHERE "status" = 'ACTIVE';
