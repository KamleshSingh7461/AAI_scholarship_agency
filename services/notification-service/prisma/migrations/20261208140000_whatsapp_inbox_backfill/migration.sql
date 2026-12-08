-- WhatsApp inbox: a chat for every number the platform has already messaged (login codes left out), so past
-- notifications, broadcasts and automations show in the inbox. Chats nobody has written in start as RESOLVED.
-- Data only; no schema change.

INSERT INTO "wa_conversations" ("id", "phone", "profileName", "userId", "status", "source", "lastMessageAt", "lastMessagePreview", "lastDirection", "createdAt", "updatedAt")
SELECT gen_random_uuid(), l.recipient, c.name, COALESCE(u."userId", c."userId"), 'RESOLVED', 'platform', l.at,
       LEFT(REGEXP_REPLACE(l.body, '\s+', ' ', 'g'), 90), 'OUT', f.first_at, CURRENT_TIMESTAMP
FROM (
  SELECT DISTINCT ON (recipient) recipient, body, COALESCE("sentAt", "createdAt") AS at
  FROM "notification_logs"
  WHERE channel = 'WHATSAPP' AND "templateKey" <> 'otp' AND status = 'SENT' AND recipient ~ '^\+[0-9]{8,15}$'
  ORDER BY recipient, COALESCE("sentAt", "createdAt") DESC
) l
JOIN (
  SELECT recipient, MIN("createdAt") AS first_at FROM "notification_logs"
  WHERE channel = 'WHATSAPP' AND "templateKey" <> 'otp' AND status = 'SENT' GROUP BY recipient
) f ON f.recipient = l.recipient
LEFT JOIN (
  SELECT DISTINCT ON (recipient) recipient, "userId" FROM "notification_logs"
  WHERE channel = 'WHATSAPP' AND "userId" IS NOT NULL ORDER BY recipient, "createdAt" DESC
) u ON u.recipient = l.recipient
LEFT JOIN "wa_contacts" c ON c.phone = l.recipient
ON CONFLICT ("phone") DO NOTHING;

-- People who wrote to us before the inbox existed: their message text was not saved then, only the time.
INSERT INTO "wa_conversations" ("id", "phone", "profileName", "userId", "status", "source", "lastMessageAt", "lastMessagePreview", "lastDirection", "lastInboundAt", "createdAt", "updatedAt")
SELECT gen_random_uuid(), c.phone, c.name, c."userId", 'OPEN', 'whatsapp', c."lastInboundAt", 'Wrote to us (message not saved)', 'IN', c."lastInboundAt", c."lastInboundAt", CURRENT_TIMESTAMP
FROM "wa_contacts" c
WHERE c."lastInboundAt" IS NOT NULL
ON CONFLICT ("phone") DO UPDATE SET
  "lastInboundAt" = GREATEST(COALESCE("wa_conversations"."lastInboundAt", EXCLUDED."lastInboundAt"), EXCLUDED."lastInboundAt"),
  "status" = CASE WHEN "wa_conversations"."status" = 'RESOLVED' THEN 'OPEN' ELSE "wa_conversations"."status" END,
  "lastMessagePreview" = CASE WHEN EXCLUDED."lastMessageAt" > "wa_conversations"."lastMessageAt" THEN EXCLUDED."lastMessagePreview" ELSE "wa_conversations"."lastMessagePreview" END,
  "lastDirection" = CASE WHEN EXCLUDED."lastMessageAt" > "wa_conversations"."lastMessageAt" THEN 'IN' ELSE "wa_conversations"."lastDirection" END,
  "lastMessageAt" = GREATEST("wa_conversations"."lastMessageAt", EXCLUDED."lastMessageAt");

INSERT INTO "wa_conversation_events" ("id", "conversationId", "kind", "body", "actorName", "createdAt")
SELECT gen_random_uuid(), w.id, 'note',
       'Wrote to us on WhatsApp at ' || TO_CHAR(c."lastInboundAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY HH24:MI') || ' IST, before the inbox existed, so the message text was not saved.',
       'System', c."lastInboundAt"
FROM "wa_contacts" c JOIN "wa_conversations" w ON w.phone = c.phone
WHERE c."lastInboundAt" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "wa_messages" m WHERE m."conversationId" = w.id AND m.direction = 'IN');
