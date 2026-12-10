-- WhatsApp auto-reply menu: per-chat bot state, auto-reply flag on messages, and the editable settings row.
ALTER TABLE "wa_conversations" ADD COLUMN "botMode" TEXT NOT NULL DEFAULT 'BOT';
ALTER TABLE "wa_conversations" ADD COLUMN "botHandoverAt" TIMESTAMP(3);
ALTER TABLE "wa_conversations" ADD COLUMN "botLastAt" TIMESTAMP(3);
ALTER TABLE "wa_conversations" ADD COLUMN "botMisses" INTEGER NOT NULL DEFAULT 0;

-- Chats staff are already working on (assigned, or answered by staff, and not resolved) stay with the team.
UPDATE "wa_conversations" c SET "botMode" = 'HUMAN'
WHERE c.status <> 'RESOLVED'
  AND (c."assigneeId" IS NOT NULL OR EXISTS (SELECT 1 FROM "wa_messages" m WHERE m."conversationId" = c.id AND m.direction = 'OUT' AND m."sentById" IS NOT NULL));

ALTER TABLE "wa_messages" ADD COLUMN "auto" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "wa_bot_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "texts" JSONB NOT NULL DEFAULT '{}',
    "pushedAt" TIMESTAMP(3),
    "updatedById" UUID,
    "updatedByName" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_bot_settings_pkey" PRIMARY KEY ("id")
);
