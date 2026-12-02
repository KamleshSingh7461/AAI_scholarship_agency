-- GST tax invoices for athlete memberships share the admin-fee invoice series.
ALTER TABLE "tax_invoices" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'ADMIN_FEE';
ALTER TABLE "tax_invoices" ADD COLUMN "membershipId" UUID;
ALTER TABLE "tax_invoices" ALTER COLUMN "awardId" DROP NOT NULL;
ALTER TABLE "tax_invoices" ALTER COLUMN "applicationId" DROP NOT NULL;
CREATE UNIQUE INDEX "tax_invoices_membershipId_key" ON "tax_invoices"("membershipId");
