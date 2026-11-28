-- GST tax invoices for the service fee
ALTER TABLE "awards" ADD COLUMN "agencyFeePaymentRef" TEXT,
ADD COLUMN "agencyFeeInvoiceId" UUID,
ADD COLUMN "agencyFeeInvoiceNo" TEXT,
ADD COLUMN "agencyFeeInvoiceDocumentId" UUID;

CREATE TABLE "tax_invoices" (
    "id" UUID NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "financialYear" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "awardId" UUID NOT NULL,
    "applicationId" UUID NOT NULL,
    "athleteUserId" UUID NOT NULL,
    "supplier" JSONB NOT NULL,
    "recipient" JSONB NOT NULL,
    "placeOfSupply" TEXT NOT NULL,
    "placeOfSupplyCode" TEXT NOT NULL,
    "sac" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "taxableInr" BIGINT NOT NULL,
    "supplyType" TEXT NOT NULL,
    "cgstBps" INTEGER NOT NULL DEFAULT 0,
    "sgstBps" INTEGER NOT NULL DEFAULT 0,
    "igstBps" INTEGER NOT NULL DEFAULT 0,
    "cgstInr" BIGINT NOT NULL DEFAULT 0,
    "sgstInr" BIGINT NOT NULL DEFAULT 0,
    "igstInr" BIGINT NOT NULL DEFAULT 0,
    "totalInr" BIGINT NOT NULL,
    "paymentRef" TEXT,
    "paidAt" TIMESTAMP(3),
    "documentId" UUID,
    "sha256" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tax_invoices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tax_invoices_invoiceNo_key" ON "tax_invoices"("invoiceNo");
CREATE UNIQUE INDEX "tax_invoices_awardId_key" ON "tax_invoices"("awardId");
CREATE UNIQUE INDEX "tax_invoices_financialYear_seq_key" ON "tax_invoices"("financialYear", "seq");
CREATE INDEX "tax_invoices_invoiceDate_idx" ON "tax_invoices"("invoiceDate");

CREATE TABLE "invoice_counters" (
    "financialYear" TEXT NOT NULL,
    "lastSeq" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "invoice_counters_pkey" PRIMARY KEY ("financialYear")
);
