-- Public university profile: branding, details and homepage featuring
ALTER TABLE "universities" ADD COLUMN "tagline" TEXT,
ADD COLUMN "coverImageUrl" TEXT,
ADD COLUMN "establishedYear" INTEGER,
ADD COLUMN "accreditations" TEXT,
ADD COLUMN "address" TEXT,
ADD COLUMN "publicEmail" TEXT,
ADD COLUMN "publicPhone" TEXT,
ADD COLUMN "highlights" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "facilities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "sportsOffered" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "galleryUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "socialLinks" JSONB,
ADD COLUMN "featured" BOOLEAN NOT NULL DEFAULT false;
