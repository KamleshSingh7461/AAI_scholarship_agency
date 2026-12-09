-- The 8% agency commission is discontinued: athletes pay only the admin fee, universities pay no commission.
-- Columns stay for old rows; new programs default to 0 and existing programs are reset to 0.
ALTER TABLE "scholarship_programs" ALTER COLUMN "commissionBps" SET DEFAULT 0;
UPDATE "scholarship_programs" SET "commissionBps" = 0, "universityCommissionShareBps" = 0
WHERE "commissionBps" <> 0 OR "universityCommissionShareBps" <> 0;
