-- One answer per question: who read what, what was answered, and one id per message sent from a phone.
ALTER TABLE "wa_messages" ADD COLUMN "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "wa_messages" ADD COLUMN "clientId" UUID;
UPDATE "wa_messages" SET "receivedAt" = "createdAt";
CREATE UNIQUE INDEX "wa_messages_clientId_key" ON "wa_messages"("clientId");
CREATE INDEX "wa_messages_conversationId_receivedAt_idx" ON "wa_messages"("conversationId", "receivedAt");

ALTER TABLE "wa_conversations" ADD COLUMN "clearedAt" TIMESTAMP(3);
ALTER TABLE "wa_conversations" ADD COLUMN "windowWarnedAt" TIMESTAMP(3);
-- Chats with nothing unread: all answered. Others: answered up to the message before the unread ones.
UPDATE "wa_conversations" SET "clearedAt" = CURRENT_TIMESTAMP WHERE "unreadCount" = 0;
UPDATE "wa_conversations" c SET "clearedAt" = (
  SELECT m."receivedAt" FROM "wa_messages" m
  WHERE m."conversationId" = c."id" AND m."direction" = 'IN' AND m."kind" NOT IN ('reaction', 'request_welcome')
  ORDER BY m."receivedAt" DESC OFFSET c."unreadCount" LIMIT 1
) WHERE c."unreadCount" > 0;

CREATE TABLE "wa_reads" (
    "conversationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "readAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_reads_pkey" PRIMARY KEY ("conversationId", "userId")
);
ALTER TABLE "wa_reads" ADD CONSTRAINT "wa_reads_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "wa_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
