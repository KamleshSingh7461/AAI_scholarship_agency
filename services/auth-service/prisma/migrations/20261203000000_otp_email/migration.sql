-- Email login codes for the staff & university portal
ALTER TABLE "otp_challenges" ALTER COLUMN "phone" DROP NOT NULL;
ALTER TABLE "otp_challenges" ADD COLUMN "email" TEXT;
CREATE INDEX "otp_challenges_email_createdAt_idx" ON "otp_challenges"("email", "createdAt");
