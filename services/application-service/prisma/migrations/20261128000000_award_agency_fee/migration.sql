-- Agency fee (e.g. 6% of the total scholarship value) due from the athlete once the university approves
ALTER TABLE "awards" ADD COLUMN "agencyFeeBps" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "agencyFeeBaseInr" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN "agencyFeeTaxInr" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN "agencyFeeTotalInr" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN "agencyFeeStatus" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN "agencyFeeOrderId" UUID,
ADD COLUMN "agencyFeePaidAt" TIMESTAMP(3),
ADD COLUMN "agencyFeeNote" TEXT,
ADD COLUMN "agencyFeeSettledById" UUID;
