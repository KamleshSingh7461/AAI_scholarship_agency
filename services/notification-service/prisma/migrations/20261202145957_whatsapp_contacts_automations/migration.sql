-- AlterTable
ALTER TABLE "notification_logs" ADD COLUMN     "automationId" UUID;

-- CreateTable
CREATE TABLE "wa_contacts" (
    "phone" TEXT NOT NULL,
    "name" TEXT,
    "sport" TEXT,
    "city" TEXT,
    "state" TEXT,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "note" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "userId" UUID,
    "signedUpAt" TIMESTAMP(3),
    "lastInboundAt" TIMESTAMP(3),
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_contacts_pkey" PRIMARY KEY ("phone")
);

-- CreateTable
CREATE TABLE "wa_automations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "recipe" TEXT,
    "audience" JSONB NOT NULL,
    "templateName" TEXT NOT NULL,
    "templateLang" TEXT NOT NULL,
    "templateCategory" TEXT,
    "template" JSONB NOT NULL,
    "params" JSONB NOT NULL,
    "waitDays" INTEGER NOT NULL DEFAULT 1,
    "repeatEveryDays" INTEGER NOT NULL DEFAULT 0,
    "maxSends" INTEGER NOT NULL DEFAULT 1,
    "onlyWithMatches" BOOLEAN NOT NULL DEFAULT false,
    "dailyLimit" INTEGER NOT NULL DEFAULT 500,
    "lastRunAt" TIMESTAMP(3),
    "lastRunSent" INTEGER NOT NULL DEFAULT 0,
    "lastRunNote" TEXT,
    "createdById" UUID,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_automations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_automation_sends" (
    "automationId" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "userId" UUID,
    "count" INTEGER NOT NULL DEFAULT 1,
    "firstSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_automation_sends_pkey" PRIMARY KEY ("automationId","phone")
);

-- CreateIndex
CREATE INDEX "wa_contacts_tags_idx" ON "wa_contacts" USING GIN ("tags");

-- CreateIndex
CREATE INDEX "wa_contacts_userId_idx" ON "wa_contacts"("userId");

-- CreateIndex
CREATE INDEX "wa_contacts_createdAt_idx" ON "wa_contacts"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "wa_automations_slug_key" ON "wa_automations"("slug");

-- CreateIndex
CREATE INDEX "wa_automation_sends_phone_lastSentAt_idx" ON "wa_automation_sends"("phone", "lastSentAt");

-- CreateIndex
CREATE INDEX "notification_logs_automationId_status_idx" ON "notification_logs"("automationId", "status");

-- CreateIndex
CREATE INDEX "notification_logs_recipient_createdAt_idx" ON "notification_logs"("recipient", "createdAt");
