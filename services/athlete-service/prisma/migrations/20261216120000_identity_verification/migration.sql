-- CreateTable
CREATE TABLE "identity_verifications" (
    "id" UUID NOT NULL,
    "profileId" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "subjectHash" TEXT NOT NULL,
    "verifiedName" TEXT NOT NULL,
    "verifiedDateOfBirth" DATE NOT NULL,
    "verifiedGender" TEXT,
    "mismatch" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pendingAddress" JSONB,
    "consentAt" TIMESTAMP(3) NOT NULL,
    "consentBy" TEXT NOT NULL,
    "consentGuardianName" TEXT,
    "consentVersion" TEXT NOT NULL,
    "verifiedAt" TIMESTAMP(3),
    "decidedById" UUID,
    "decidedAt" TIMESTAMP(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "identity_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "identity_verifications_profileId_key" ON "identity_verifications"("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "identity_verifications_subjectHash_key" ON "identity_verifications"("subjectHash");

-- CreateIndex
CREATE INDEX "identity_verifications_status_idx" ON "identity_verifications"("status");

-- AddForeignKey
ALTER TABLE "identity_verifications" ADD CONSTRAINT "identity_verifications_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "athlete_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

