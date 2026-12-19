-- University requests: when, how and to whom the athlete was sent, and when we last asked the athlete for documents.
ALTER TABLE "university_requests" ADD COLUMN "sentAt" TIMESTAMP(3);
ALTER TABLE "university_requests" ADD COLUMN "sentById" UUID;
ALTER TABLE "university_requests" ADD COLUMN "sentTo" TEXT;
ALTER TABLE "university_requests" ADD COLUMN "sentVia" TEXT;
ALTER TABLE "university_requests" ADD COLUMN "docsAskedAt" TIMESTAMP(3);
ALTER TABLE "university_requests" ADD COLUMN "docsAskCount" INTEGER NOT NULL DEFAULT 0;
