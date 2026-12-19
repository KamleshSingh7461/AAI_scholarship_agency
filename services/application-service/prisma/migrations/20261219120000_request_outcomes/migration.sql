-- University requests: who agreed to share the athlete's details, and the scholarship application a request became.
ALTER TABLE "university_requests" ADD COLUMN "consentAt" TIMESTAMP(3);
ALTER TABLE "university_requests" ADD COLUMN "consentBy" TEXT;
ALTER TABLE "university_requests" ADD COLUMN "consentName" TEXT;
ALTER TABLE "university_requests" ADD COLUMN "consentVersion" TEXT;
ALTER TABLE "university_requests" ADD COLUMN "applicationId" UUID;
-- "Closed" is now "Not selected".
UPDATE "university_requests" SET "status" = 'NOT_SELECTED' WHERE "status" = 'CLOSED';
