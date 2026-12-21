-- AlterTable
ALTER TABLE "applications" ADD COLUMN     "approvalDocumentId" UUID,
ADD COLUMN     "approvalNote" TEXT,
ADD COLUMN     "approvalRecordedAt" TIMESTAMP(3),
ADD COLUMN     "approvalRecordedById" UUID,
ADD COLUMN     "approvalRecordedByRole" TEXT;

-- CreateIndex
CREATE INDEX "applications_approvalRecordedAt_idx" ON "applications"("approvalRecordedAt");
