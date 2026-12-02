-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "campaign_links" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "destination_url" TEXT NOT NULL,
    "utm_source" TEXT NOT NULL,
    "utm_medium" TEXT NOT NULL,
    "utm_campaign" TEXT NOT NULL,
    "utm_content" TEXT,
    "utm_term" TEXT,
    "notes" TEXT,
    "click_count" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "created_by_name" TEXT,
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "link_clicks" (
    "id" UUID NOT NULL,
    "link_id" UUID NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "referrer_host" TEXT,
    "device" TEXT,
    "is_bot" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "link_clicks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitors" (
    "id" UUID NOT NULL,
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "device" TEXT,

    CONSTRAINT "visitors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "touches" (
    "id" UUID NOT NULL,
    "visitor_id" UUID NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "channel" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "medium" TEXT NOT NULL,
    "campaign" TEXT,
    "content" TEXT,
    "term" TEXT,
    "gclid" TEXT,
    "fbclid" TEXT,
    "referrer_host" TEXT,
    "landing_path" TEXT NOT NULL,
    "site" TEXT NOT NULL,
    "link_code" TEXT,

    CONSTRAINT "touches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "web_events" (
    "id" UUID NOT NULL,
    "visitor_id" UUID NOT NULL,
    "user_id" UUID,
    "type" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "site" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "href" TEXT,
    "label" TEXT,

    CONSTRAINT "web_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "visitor_identities" (
    "visitor_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "linked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "visitor_identities_pkey" PRIMARY KEY ("visitor_id","user_id")
);

-- CreateTable
CREATE TABLE "conversions" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "reference_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "value_minor" BIGINT,
    "currency" TEXT,
    "attributed_at" TIMESTAMP(3),
    "ft_channel" TEXT,
    "ft_source" TEXT,
    "ft_medium" TEXT,
    "ft_campaign" TEXT,
    "ft_content" TEXT,
    "ft_term" TEXT,
    "ft_link_code" TEXT,
    "ft_at" TIMESTAMP(3),
    "lt_channel" TEXT,
    "lt_source" TEXT,
    "lt_medium" TEXT,
    "lt_campaign" TEXT,
    "lt_content" TEXT,
    "lt_term" TEXT,
    "lt_link_code" TEXT,
    "lt_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "athlete_names" (
    "user_id" UUID NOT NULL,
    "athlete_code" TEXT,
    "full_name" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "athlete_names_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processed_events" (
    "event_id" UUID NOT NULL,
    "handler" TEXT NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "processed_events_pkey" PRIMARY KEY ("event_id","handler")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "actor_id" TEXT,
    "actor_role" TEXT,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "ip" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "campaign_links_code_key" ON "campaign_links"("code");

-- CreateIndex
CREATE INDEX "campaign_links_utm_campaign_idx" ON "campaign_links"("utm_campaign");

-- CreateIndex
CREATE INDEX "link_clicks_link_id_occurred_at_idx" ON "link_clicks"("link_id", "occurred_at");

-- CreateIndex
CREATE INDEX "link_clicks_occurred_at_idx" ON "link_clicks"("occurred_at");

-- CreateIndex
CREATE INDEX "visitors_last_seen_at_idx" ON "visitors"("last_seen_at");

-- CreateIndex
CREATE INDEX "touches_visitor_id_occurred_at_idx" ON "touches"("visitor_id", "occurred_at");

-- CreateIndex
CREATE INDEX "touches_occurred_at_idx" ON "touches"("occurred_at");

-- CreateIndex
CREATE INDEX "touches_campaign_idx" ON "touches"("campaign");

-- CreateIndex
CREATE INDEX "web_events_occurred_at_idx" ON "web_events"("occurred_at");

-- CreateIndex
CREATE INDEX "web_events_visitor_id_occurred_at_idx" ON "web_events"("visitor_id", "occurred_at");

-- CreateIndex
CREATE INDEX "web_events_type_occurred_at_idx" ON "web_events"("type", "occurred_at");

-- CreateIndex
CREATE INDEX "visitor_identities_user_id_idx" ON "visitor_identities"("user_id");

-- CreateIndex
CREATE INDEX "conversions_user_id_idx" ON "conversions"("user_id");

-- CreateIndex
CREATE INDEX "conversions_occurred_at_idx" ON "conversions"("occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversions_type_reference_id_key" ON "conversions"("type", "reference_id");

-- CreateIndex
CREATE INDEX "outbox_events_published_at_created_at_idx" ON "outbox_events"("published_at", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "link_clicks" ADD CONSTRAINT "link_clicks_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "campaign_links"("id") ON DELETE CASCADE ON UPDATE CASCADE;

