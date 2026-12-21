-- AlterTable
ALTER TABLE "sessions" ADD COLUMN     "client" TEXT NOT NULL DEFAULT 'WEB';

-- CreateTable
CREATE TABLE "staff_phones" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "installHash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "osVersion" TEXT,
    "appVersion" TEXT NOT NULL,
    "pushToken" TEXT,
    "sessionFamily" UUID,
    "idChecks" TEXT NOT NULL DEFAULT 'NONE',
    "idChecksById" UUID,
    "idChecksAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_phones_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_phones_pushToken_key" ON "staff_phones"("pushToken");

-- CreateIndex
CREATE INDEX "staff_phones_sessionFamily_idx" ON "staff_phones"("sessionFamily");

-- CreateIndex
CREATE UNIQUE INDEX "staff_phones_userId_installHash_key" ON "staff_phones"("userId", "installHash");

-- AddForeignKey
ALTER TABLE "staff_phones" ADD CONSTRAINT "staff_phones_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
