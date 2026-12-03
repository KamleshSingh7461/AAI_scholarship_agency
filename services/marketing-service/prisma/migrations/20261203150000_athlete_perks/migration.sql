-- Prizes for referring athletes who became members.
CREATE TABLE "athlete_perks" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "milestone" INTEGER NOT NULL,
    "coupon_code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UNLOCKED',
    "unlocked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delivered_at" TIMESTAMP(3),
    "delivered_by_name" TEXT,
    "note" TEXT,
    "revoked_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "athlete_perks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "athlete_perks_coupon_code_key" ON "athlete_perks"("coupon_code");
CREATE UNIQUE INDEX "athlete_perks_user_id_milestone_kind_key" ON "athlete_perks"("user_id", "milestone", "kind");
CREATE INDEX "athlete_perks_status_kind_idx" ON "athlete_perks"("status", "kind");
