-- AlterTable
ALTER TABLE "users" ADD COLUMN     "emailVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "extraRoles" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Staff who already log in with their email keep that; every later change has to be confirmed.
UPDATE "users" SET "emailVerifiedAt" = CURRENT_TIMESTAMP WHERE "email" IS NOT NULL AND "role" <> 'ATHLETE';
