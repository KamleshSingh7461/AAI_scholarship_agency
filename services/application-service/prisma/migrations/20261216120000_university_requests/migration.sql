-- "Apply here" on a university without an open scholarship: checked by our team, counts towards the free limits.
CREATE TABLE "university_requests" (
    "id" UUID NOT NULL,
    "athleteUserId" UUID NOT NULL,
    "athleteProfileId" UUID NOT NULL,
    "athleteCode" TEXT NOT NULL,
    "athleteName" TEXT NOT NULL,
    "athletePhone" TEXT NOT NULL,
    "athleteEmail" TEXT,
    "sport" TEXT,
    "universityId" UUID NOT NULL,
    "universityName" TEXT NOT NULL,
    "memberUntil" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "staffNote" TEXT,
    "handledById" UUID,
    "handledAt" TIMESTAMP(3),
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "university_requests_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "university_requests_athleteUserId_universityId_key" ON "university_requests"("athleteUserId", "universityId");
CREATE INDEX "university_requests_status_requestedAt_idx" ON "university_requests"("status", "requestedAt");
CREATE INDEX "university_requests_universityId_status_idx" ON "university_requests"("universityId", "status");
