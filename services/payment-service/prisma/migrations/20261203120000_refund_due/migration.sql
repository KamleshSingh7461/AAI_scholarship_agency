-- Payments that could not be used (paid twice, or for a membership attempt that was no longer open).
ALTER TABLE "payment_orders" ADD COLUMN "refundDue" TEXT;
ALTER TABLE "payment_orders" ADD COLUMN "duplicateOfId" UUID;
CREATE INDEX "payment_orders_refundDue_idx" ON "payment_orders"("refundDue") WHERE "refundDue" IS NOT NULL;
