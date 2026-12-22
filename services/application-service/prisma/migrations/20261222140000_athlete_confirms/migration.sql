-- AlterTable
ALTER TABLE "applications" ADD COLUMN "confirmAskedAt" TIMESTAMP(3),
ADD COLUMN "confirmAskCount" INTEGER NOT NULL DEFAULT 0;
