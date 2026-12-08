-- Employee profile details on referral codes
ALTER TABLE "referral_codes" ADD COLUMN "employee_id" TEXT;
ALTER TABLE "referral_codes" ADD COLUMN "designation" TEXT;
ALTER TABLE "referral_codes" ADD COLUMN "city" TEXT;
ALTER TABLE "referral_codes" ADD COLUMN "joined_on" DATE;
