-- Custom revenue ranges filter and bucket payments by the restaurant business
-- day. Store that calendar date explicitly (Asia/Kathmandu) and keep it in sync
-- from `paidAt` with a trigger, so reports are independent of host timezones.

ALTER TABLE "Payment" ADD COLUMN "businessDate" DATE;

-- Backfill the ledger. Prisma stores `paidAt` as UTC in a timestamp without
-- time zone, so interpret it as UTC before converting to Kathmandu local time.
UPDATE "Payment"
SET "businessDate" = (("paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kathmandu')::date;

ALTER TABLE "Payment" ALTER COLUMN "businessDate" SET NOT NULL;

CREATE INDEX "Payment_restaurantId_businessDate_idx"
    ON "Payment"("restaurantId", "businessDate");

CREATE OR REPLACE FUNCTION "Payment_set_business_date"()
RETURNS TRIGGER AS $$
BEGIN
    NEW."businessDate" :=
        ((NEW."paidAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kathmandu')::date;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Payment_business_date_trigger"
BEFORE INSERT OR UPDATE OF "paidAt" ON "Payment"
FOR EACH ROW EXECUTE FUNCTION "Payment_set_business_date"();
