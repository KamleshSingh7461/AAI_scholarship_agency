-- AlterTable
ALTER TABLE "notification_logs" ADD COLUMN     "campaignId" UUID;

-- CreateTable
CREATE TABLE "wa_campaigns" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "templateName" TEXT NOT NULL,
    "templateLang" TEXT NOT NULL,
    "templateCategory" TEXT,
    "template" JSONB NOT NULL,
    "params" JSONB NOT NULL,
    "audience" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "scheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "recipientCount" INTEGER NOT NULL DEFAULT 0,
    "skippedCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" UUID,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_opt_outs" (
    "phone" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_opt_outs_pkey" PRIMARY KEY ("phone")
);

-- CreateIndex
CREATE UNIQUE INDEX "wa_campaigns_slug_key" ON "wa_campaigns"("slug");

-- CreateIndex
CREATE INDEX "wa_campaigns_status_scheduledAt_idx" ON "wa_campaigns"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "notification_logs_campaignId_status_idx" ON "notification_logs"("campaignId", "status");
