ALTER TABLE "User" ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "Meal" ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "ReviewModeration" ("id" TEXT NOT NULL,"reviewId" TEXT NOT NULL,"moderatorId" TEXT NOT NULL,"reason" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "ReviewModeration_pkey" PRIMARY KEY("id"));
CREATE UNIQUE INDEX "ReviewModeration_reviewId_key" ON "ReviewModeration"("reviewId");
CREATE INDEX "ReviewModeration_moderatorId_createdAt_idx" ON "ReviewModeration"("moderatorId","createdAt");
ALTER TABLE "ReviewModeration" ADD CONSTRAINT "ReviewModeration_reviewId_fkey" FOREIGN KEY("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ReviewModeration" ADD CONSTRAINT "ReviewModeration_moderatorId_fkey" FOREIGN KEY("moderatorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
