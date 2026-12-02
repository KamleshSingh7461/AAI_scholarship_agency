-- CreateTable
CREATE TABLE "campaign_names" (
    "campaign" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "updated_by_id" UUID,
    "updated_by_name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campaign_names_pkey" PRIMARY KEY ("campaign")
);
