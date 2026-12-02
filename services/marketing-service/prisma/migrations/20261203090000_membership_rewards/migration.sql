-- AlterTable
ALTER TABLE "referral_codes" ADD COLUMN     "owner_type" TEXT NOT NULL DEFAULT 'EMPLOYEE',
ADD COLUMN     "owner_user_id" UUID;

-- AlterTable
ALTER TABLE "referrals" ADD COLUMN     "review" TEXT NOT NULL DEFAULT 'OK',
ADD COLUMN     "review_note" TEXT;

-- CreateTable
CREATE TABLE "program_settings" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "program_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "profile_completions" (
    "user_id" UUID NOT NULL,
    "completed_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "profile_completions_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" UUID NOT NULL,
    "membership_no" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "amount_minor" BIGINT NOT NULL,
    "tax_minor" BIGINT NOT NULL,
    "payment_order_id" UUID,
    "paid_at" TIMESTAMP(3),
    "starts_at" TIMESTAMP(3),
    "ends_at" TIMESTAMP(3),
    "coupon_code" TEXT,
    "refunded_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coin_entries" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "remaining" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMP(3),
    "dedupe_key" TEXT NOT NULL,
    "ref_type" TEXT,
    "ref_id" TEXT,
    "note" TEXT,
    "created_by_id" UUID,
    "created_by_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coin_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_points" (
    "id" UUID NOT NULL,
    "code_id" UUID NOT NULL,
    "athlete_user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "source_id" TEXT NOT NULL,
    "earned_at" TIMESTAMP(3) NOT NULL,
    "reversed_at" TIMESTAMP(3),
    "reverse_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_points_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "memberships_membership_no_key" ON "memberships"("membership_no");

-- CreateIndex
CREATE UNIQUE INDEX "memberships_coupon_code_key" ON "memberships"("coupon_code");

-- CreateIndex
CREATE INDEX "memberships_user_id_status_idx" ON "memberships"("user_id", "status");

-- CreateIndex
CREATE INDEX "memberships_status_ends_at_idx" ON "memberships"("status", "ends_at");

-- CreateIndex
CREATE INDEX "memberships_paid_at_idx" ON "memberships"("paid_at");

-- CreateIndex
CREATE UNIQUE INDEX "coin_entries_dedupe_key_key" ON "coin_entries"("dedupe_key");

-- CreateIndex
CREATE INDEX "coin_entries_user_id_created_at_idx" ON "coin_entries"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "coin_entries_kind_created_at_idx" ON "coin_entries"("kind", "created_at");

-- CreateIndex
CREATE INDEX "coin_entries_expires_at_remaining_idx" ON "coin_entries"("expires_at", "remaining");

-- CreateIndex
CREATE INDEX "employee_points_code_id_earned_at_idx" ON "employee_points"("code_id", "earned_at");

-- CreateIndex
CREATE INDEX "employee_points_earned_at_idx" ON "employee_points"("earned_at");

-- CreateIndex
CREATE UNIQUE INDEX "employee_points_kind_athlete_user_id_key" ON "employee_points"("kind", "athlete_user_id");

-- CreateIndex
CREATE INDEX "referral_codes_owner_user_id_idx" ON "referral_codes"("owner_user_id");

-- CreateIndex
CREATE INDEX "referral_codes_owner_type_idx" ON "referral_codes"("owner_type");

-- AddForeignKey
ALTER TABLE "employee_points" ADD CONSTRAINT "employee_points_code_id_fkey" FOREIGN KEY ("code_id") REFERENCES "referral_codes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Membership numbers (MEM-YYYY-NNNNNN).
CREATE SEQUENCE IF NOT EXISTS "membership_no_seq" START 1;

-- Profiles already completed since campaign tracking started (older ones are synced from athlete-service on start-up).
INSERT INTO "profile_completions" ("user_id", "completed_at")
SELECT "user_id", MIN("occurred_at") FROM "conversions" WHERE "type" = 'PROFILE_COMPLETED' GROUP BY "user_id"
ON CONFLICT ("user_id") DO NOTHING;
