-- When a paused broadcast was last resumed: the auto-pause only counts messages sent since then.
ALTER TABLE "wa_campaigns" ADD COLUMN "resumedAt" TIMESTAMP(3);
