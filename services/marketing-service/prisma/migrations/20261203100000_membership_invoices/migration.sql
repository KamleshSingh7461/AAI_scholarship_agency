-- Payment reference and the GST tax invoice (issued by application-service) on each paid membership.
ALTER TABLE "memberships" ADD COLUMN "payment_ref" TEXT;
ALTER TABLE "memberships" ADD COLUMN "invoice_no" TEXT;
ALTER TABLE "memberships" ADD COLUMN "invoice_document_id" UUID;
