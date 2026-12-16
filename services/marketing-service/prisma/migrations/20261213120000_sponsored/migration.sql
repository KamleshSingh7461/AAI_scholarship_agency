-- Sponsored university cards and corner pop-ups (app Home + athlete portal)
CREATE TABLE "sponsored_placements" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "university_id" UUID,
    "university_name" TEXT,
    "university_slug" TEXT,
    "headline" TEXT NOT NULL,
    "subline" TEXT,
    "cta_label" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "target_id" UUID,
    "logo_url" TEXT,
    "image_url" TEXT,
    "surfaces" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "sports" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "price_minor" BIGINT,
    "invoice_status" TEXT NOT NULL DEFAULT 'NOT_INVOICED',
    "invoice_ref" TEXT,
    "created_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sponsored_placements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "sponsored_placements_kind_active_starts_at_ends_at_idx" ON "sponsored_placements"("kind", "active", "starts_at", "ends_at");

CREATE TABLE "sponsored_daily" (
    "placement_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "views" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "sponsored_daily_pkey" PRIMARY KEY ("placement_id","day")
);
ALTER TABLE "sponsored_daily" ADD CONSTRAINT "sponsored_daily_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "sponsored_placements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "sponsored_clicks" (
    "id" UUID NOT NULL,
    "placement_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "clicked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "sponsored_clicks_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "sponsored_clicks_user_id_clicked_at_idx" ON "sponsored_clicks"("user_id", "clicked_at");

CREATE TABLE "sponsored_applications" (
    "application_id" UUID NOT NULL,
    "placement_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sponsored_applications_pkey" PRIMARY KEY ("application_id")
);
CREATE INDEX "sponsored_applications_placement_id_occurred_at_idx" ON "sponsored_applications"("placement_id", "occurred_at");
