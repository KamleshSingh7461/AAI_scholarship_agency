-- AlterTable
ALTER TABLE "applications" ADD COLUMN "approvalReturnedAt" TIMESTAMP(3),
ADD COLUMN "approvalReturnReason" TEXT;

-- AlterTable
ALTER TABLE "university_requests" ADD COLUMN "answeredAt" TIMESTAMP(3),
ADD COLUMN "universityNote" TEXT;
