-- In-app e-signing: one-time code to the signer's phone, and the signed PDF's fingerprint
ALTER TABLE "envelopes" ADD COLUMN "signedDocumentSha256" TEXT,
ADD COLUMN "signOtpHash" TEXT,
ADD COLUMN "signOtpExpiresAt" TIMESTAMP(3),
ADD COLUMN "signOtpAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "signOtpSentAt" TIMESTAMP(3);
