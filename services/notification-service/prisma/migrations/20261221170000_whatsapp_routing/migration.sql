-- WhatsApp enquiry routing: a rotation of staff, round-robin assignment and one email thread per enquiry.
ALTER TABLE "wa_conversations" ADD COLUMN "refNo" SERIAL NOT NULL;
ALTER TABLE "wa_conversations" ADD COLUMN "emailThreadId" TEXT;
ALTER TABLE "wa_conversations" ADD COLUMN "emailThreadTo" TEXT;
ALTER TABLE "wa_conversations" ADD COLUMN "emailLastAt" TIMESTAMP(3);
ALTER TABLE "wa_conversations" ADD COLUMN "emailPendingAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "wa_conversations_refNo_key" ON "wa_conversations"("refNo");
CREATE INDEX "wa_conversations_emailPendingAt_idx" ON "wa_conversations"("emailPendingAt");
-- References start at WA-1001
SELECT setval(pg_get_serial_sequence('"wa_conversations"', 'refNo'), GREATEST(1000, (SELECT COALESCE(MAX("refNo"), 0) FROM "wa_conversations")), true);

CREATE TABLE "wa_routing_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "ccEmails" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "updatedById" UUID,
    "updatedByName" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_routing_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "wa_agents" (
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "inRotation" BOOLEAN NOT NULL DEFAULT true,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "lastAssignedAt" TIMESTAMP(3),
    "assignedCount" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_agents_pkey" PRIMARY KEY ("userId")
);
