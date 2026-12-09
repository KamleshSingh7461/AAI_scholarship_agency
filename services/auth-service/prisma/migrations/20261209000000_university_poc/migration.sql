-- A university point of contact (UNIVERSITY_REP) can be added by email only, so a login no longer needs a mobile.
-- Every other role still always has one (enforced by the API).
ALTER TABLE "users" ALTER COLUMN "phone" DROP NOT NULL;

-- Points of contact are listed and counted per university.
CREATE INDEX "users_universityId_idx" ON "users"("universityId");
