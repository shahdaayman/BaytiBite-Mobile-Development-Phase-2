CREATE TABLE "AuthSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "AuthSession_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "AuthSession_userId_revokedAt_idx" ON "AuthSession"("userId", "revokedAt");
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payment"
  ADD COLUMN "initiationState" TEXT NOT NULL DEFAULT 'IDLE',
  ADD COLUMN "initiationKey" TEXT,
  ADD COLUMN "initiationStartedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "Payment_initiationKey_key" ON "Payment"("initiationKey");
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_initiationState_check" CHECK ("initiationState" IN ('IDLE','RESERVED','READY','AMBIGUOUS'));
