-- AlterTable
ALTER TABLE "identity_verifications" ADD COLUMN "personHash" TEXT,
ADD COLUMN "verifiedYearOfBirth" INTEGER,
ALTER COLUMN "verifiedDateOfBirth" DROP NOT NULL;

-- Checks made before this change all had a full date
UPDATE "identity_verifications" SET "verifiedYearOfBirth" = EXTRACT(YEAR FROM "verifiedDateOfBirth")::INTEGER;
ALTER TABLE "identity_verifications" ALTER COLUMN "verifiedYearOfBirth" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "identity_verifications_personHash_key" ON "identity_verifications"("personHash");
