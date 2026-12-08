-- Retrying people Meta held back (131049), daily caps and auto-pause for broadcasts.
ALTER TABLE "notification_logs" ADD COLUMN "retryOfId" UUID;
ALTER TABLE "notification_logs" ADD COLUMN "retryCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "notification_logs" ADD COLUMN "retriedAt" TIMESTAMP(3);

ALTER TABLE "wa_campaigns" ADD COLUMN "dailyLimit" INTEGER;
ALTER TABLE "wa_campaigns" ADD COLUMN "pauseReason" TEXT;
ALTER TABLE "wa_campaigns" ADD COLUMN "pausedAt" TIMESTAMP(3);

ALTER TABLE "wa_automation_sends" ADD COLUMN "heldCount" INTEGER NOT NULL DEFAULT 0;

-- One-time reset: everyone an automation could not reach because Meta held the message back (131049) may get it
-- again. Their send count goes down by the held-back messages (heldCount stays 0, so the automatic retries still apply),
-- and those messages are marked as retried so results count the next try instead.
WITH held AS (
  SELECT id, "automationId", recipient FROM "notification_logs"
  WHERE "automationId" IS NOT NULL AND "retriedAt" IS NULL
    AND (("deliveryStatus" = 'failed' AND "deliveryError" LIKE '131049%') OR (status = 'FAILED' AND error ~ '"code":\s*131049'))
), per AS (
  SELECT "automationId", recipient, count(*)::int AS n FROM held GROUP BY 1, 2
), upd AS (
  UPDATE "wa_automation_sends" s SET count = greatest(s.count - per.n, 0)
  FROM per WHERE s."automationId" = per."automationId" AND s.phone = per.recipient
  RETURNING s."automationId"
)
UPDATE "notification_logs" l SET "retriedAt" = now() FROM held WHERE l.id = held.id;
