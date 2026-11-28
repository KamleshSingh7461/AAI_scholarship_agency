-- WhatsApp delivery receipts (Meta webhook)
ALTER TABLE "notification_logs" ADD COLUMN "deliveryStatus" TEXT,
ADD COLUMN "deliveryError" TEXT,
ADD COLUMN "deliveredAt" TIMESTAMP(3),
ADD COLUMN "readAt" TIMESTAMP(3);
CREATE INDEX "notification_logs_providerMessageId_idx" ON "notification_logs"("providerMessageId");
