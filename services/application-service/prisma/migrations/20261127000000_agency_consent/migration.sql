-- Agency-fee consent accepted by the athlete (or guardian) before applying
ALTER TABLE "applications" ADD COLUMN "agencyConsent" JSONB,
ADD COLUMN "agencyConsentAt" TIMESTAMP(3);
