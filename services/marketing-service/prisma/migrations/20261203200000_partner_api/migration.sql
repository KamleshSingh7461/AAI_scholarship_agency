-- FGSN partner API: coupon redemptions and signed webhooks.
CREATE TABLE "partner_redemptions" (
    "id" UUID NOT NULL,
    "partner" TEXT NOT NULL,
    "coupon_code" TEXT NOT NULL,
    "coupon_type" TEXT NOT NULL,
    "membership_id" UUID,
    "perk_id" UUID,
    "user_id" UUID NOT NULL,
    "order_ref" TEXT NOT NULL,
    "note" TEXT,
    "redeemed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMP(3),

    CONSTRAINT "partner_redemptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "partner_redemptions_partner_order_ref_key" ON "partner_redemptions"("partner", "order_ref");
CREATE INDEX "partner_redemptions_coupon_code_idx" ON "partner_redemptions"("coupon_code");
CREATE INDEX "partner_redemptions_partner_redeemed_at_idx" ON "partner_redemptions"("partner", "redeemed_at");

CREATE TABLE "partner_webhooks" (
    "id" UUID NOT NULL,
    "partner" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "partner_webhooks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "partner_webhooks_status_next_attempt_at_idx" ON "partner_webhooks"("status", "next_attempt_at");
