-- When staff were told that a chat waits longer than the reply target
ALTER TABLE "wa_conversations" ADD COLUMN "lateWarnedAt" TIMESTAMP(3);
-- For the reply figures of the last days
CREATE INDEX "wa_messages_receivedAt_idx" ON "wa_messages"("receivedAt");

-- Follow-ups staff set for themselves
CREATE TABLE "staff_reminders" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "note" TEXT NOT NULL,
    "dueAt" TIMESTAMP(3) NOT NULL,
    "about" TEXT,
    "aboutId" UUID,
    "label" TEXT,
    "pushedAt" TIMESTAMP(3),
    "doneAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_reminders_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "staff_reminders_userId_doneAt_dueAt_idx" ON "staff_reminders"("userId", "doneAt", "dueAt");
CREATE INDEX "staff_reminders_doneAt_pushedAt_dueAt_idx" ON "staff_reminders"("doneAt", "pushedAt", "dueAt");
