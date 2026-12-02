-- Members' applications are listed first to universities (kept current from membership.changed).
ALTER TABLE "applications" ADD COLUMN "memberUntil" TIMESTAMP(3);
CREATE INDEX "applications_universityId_memberUntil_idx" ON "applications"("universityId", "memberUntil");
