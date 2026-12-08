-- CreateTable
CREATE TABLE "wa_conversations" (
    "id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "profileName" TEXT,
    "userId" UUID,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "assigneeId" UUID,
    "assigneeName" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "source" TEXT NOT NULL DEFAULT 'whatsapp',
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastMessagePreview" TEXT,
    "lastDirection" TEXT,
    "lastInboundAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_messages" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "direction" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'text',
    "body" TEXT NOT NULL,
    "mediaId" TEXT,
    "mediaMime" TEXT,
    "fileName" TEXT,
    "providerMessageId" TEXT,
    "replyToProviderId" TEXT,
    "status" TEXT,
    "error" TEXT,
    "templateName" TEXT,
    "sentById" UUID,
    "sentByName" TEXT,
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_conversation_events" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT,
    "data" JSONB,
    "actorId" UUID,
    "actorName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wa_conversation_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wa_quick_replies" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "shortcut" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wa_quick_replies_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wa_conversations_phone_key" ON "wa_conversations"("phone");

-- CreateIndex
CREATE INDEX "wa_conversations_status_lastMessageAt_idx" ON "wa_conversations"("status", "lastMessageAt");

-- CreateIndex
CREATE INDEX "wa_conversations_assigneeId_lastMessageAt_idx" ON "wa_conversations"("assigneeId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "wa_conversations_lastMessageAt_idx" ON "wa_conversations"("lastMessageAt");

-- CreateIndex
CREATE INDEX "wa_conversations_userId_idx" ON "wa_conversations"("userId");

-- CreateIndex
CREATE INDEX "wa_conversations_tags_idx" ON "wa_conversations" USING GIN ("tags");

-- CreateIndex
CREATE UNIQUE INDEX "wa_messages_providerMessageId_key" ON "wa_messages"("providerMessageId");

-- CreateIndex
CREATE INDEX "wa_messages_conversationId_createdAt_idx" ON "wa_messages"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "wa_conversation_events_conversationId_createdAt_idx" ON "wa_conversation_events"("conversationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "wa_quick_replies_shortcut_key" ON "wa_quick_replies"("shortcut");

-- AddForeignKey
ALTER TABLE "wa_messages" ADD CONSTRAINT "wa_messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "wa_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wa_conversation_events" ADD CONSTRAINT "wa_conversation_events_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "wa_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- A few starter quick replies (staff can edit or delete them in the inbox)
INSERT INTO "wa_quick_replies" ("id", "title", "shortcut", "body", "updatedAt") VALUES
  (gen_random_uuid(), 'Greeting', 'hi', 'Hi {{name}}, thanks for writing to Alumni Connect India. How can we help you today?', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Finish your profile', 'profile', 'You can finish your athlete profile from your phone here: https://athlete.interested.alumniindia.com. Universities can only consider complete profiles.', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Office hours', 'hours', 'Our office is open Monday to Saturday, 10:00 AM to 6:00 PM IST. We will reply as soon as we are back.', CURRENT_TIMESTAMP),
  (gen_random_uuid(), 'Anything else?', 'close', 'Glad we could help. Is there anything else we can do for you?', CURRENT_TIMESTAMP)
ON CONFLICT ("shortcut") DO NOTHING;
