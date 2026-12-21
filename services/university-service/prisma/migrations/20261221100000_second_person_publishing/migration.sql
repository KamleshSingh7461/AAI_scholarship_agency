-- AlterTable (existing universities keep their status; only new ones start as drafts)
ALTER TABLE "universities" ADD COLUMN     "pendingChanges" JSONB,
ADD COLUMN     "preparedByIds" UUID[] DEFAULT ARRAY[]::UUID[],
ADD COLUMN     "returnNote" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "submittedById" UUID,
ALTER COLUMN "status" SET DEFAULT 'DRAFT';

-- AlterTable
ALTER TABLE "scholarship_programs" ADD COLUMN     "pendingChanges" JSONB,
ADD COLUMN     "preparedByIds" UUID[] DEFAULT ARRAY[]::UUID[],
ADD COLUMN     "returnNote" TEXT,
ADD COLUMN     "submittedAt" TIMESTAMP(3),
ADD COLUMN     "submittedById" UUID;

-- Drafts that exist already: whoever made them cannot publish them alone.
UPDATE "scholarship_programs" SET "preparedByIds" = ARRAY["createdById"] WHERE "status" = 'DRAFT' AND "createdById" IS NOT NULL;
