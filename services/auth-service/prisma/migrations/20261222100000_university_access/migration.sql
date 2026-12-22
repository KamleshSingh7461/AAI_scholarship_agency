-- AlterTable
ALTER TABLE "users" ADD COLUMN "universityAccess" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Logins from before duties existed could do everything for their university, and keep that.
UPDATE "users" SET "universityAccess" = ARRAY['HEAD'] WHERE "role" = 'UNIVERSITY_REP';
