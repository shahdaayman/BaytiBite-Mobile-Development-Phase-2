ALTER TABLE "Meal" ADD COLUMN "featuredRank" INTEGER,
ADD COLUMN "available" BOOLEAN NOT NULL DEFAULT true;

-- Preserve the seeded presentation while moving the featured decision to PostgreSQL.
UPDATE "Meal" SET "featuredRank" = 1 WHERE "id" = 'koshary';

CREATE INDEX "Meal_featuredRank_idx" ON "Meal"("featuredRank");
