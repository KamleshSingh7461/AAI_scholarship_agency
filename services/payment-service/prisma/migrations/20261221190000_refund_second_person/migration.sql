-- Refunds above a limit wait for a second person
ALTER TABLE "refunds" ADD COLUMN "decidedById" UUID, ADD COLUMN "decidedAt" TIMESTAMP(3), ADD COLUMN "decisionNote" TEXT;
CREATE INDEX "refunds_status_idx" ON "refunds"("status");
