CREATE TYPE "UserRole" AS ENUM ('CUSTOMER','ADMIN');
ALTER TABLE "User" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER';
ALTER TABLE "Order" ADD COLUMN "subtotal" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "deliveryFee" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN "estimatedMinMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN "estimatedMaxMinutes" INTEGER NOT NULL DEFAULT 45;
UPDATE "Order" SET "subtotal"=GREATEST("total"-20,0);
CREATE TABLE "DeliveryConfig" ("id" TEXT NOT NULL DEFAULT 'default',"deliveryFee" INTEGER NOT NULL DEFAULT 20,"minimumMinutes" INTEGER NOT NULL DEFAULT 30,"maximumMinutes" INTEGER NOT NULL DEFAULT 45,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "DeliveryConfig_pkey" PRIMARY KEY("id"),CONSTRAINT "DeliveryConfig_fee_check" CHECK("deliveryFee">=0),CONSTRAINT "DeliveryConfig_time_check" CHECK("minimumMinutes">0 AND "maximumMinutes">="minimumMinutes"));
INSERT INTO "DeliveryConfig" ("id","deliveryFee","minimumMinutes","maximumMinutes","updatedAt") VALUES ('default',20,30,45,CURRENT_TIMESTAMP);
CREATE TABLE "Rider" ("id" TEXT NOT NULL,"name" TEXT NOT NULL,"phone" TEXT NOT NULL,"available" BOOLEAN NOT NULL DEFAULT true,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "Rider_pkey" PRIMARY KEY("id"));
CREATE TABLE "DeliveryAssignment" ("id" TEXT NOT NULL,"orderId" TEXT NOT NULL,"riderId" TEXT NOT NULL,"assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"completedAt" TIMESTAMP(3),CONSTRAINT "DeliveryAssignment_pkey" PRIMARY KEY("id"));
CREATE TABLE "OrderStatusHistory" ("id" TEXT NOT NULL,"orderId" TEXT NOT NULL,"previousStatus" TEXT NOT NULL,"newStatus" TEXT NOT NULL,"updatedById" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "OrderStatusHistory_pkey" PRIMARY KEY("id"));
CREATE UNIQUE INDEX "DeliveryAssignment_orderId_key" ON "DeliveryAssignment"("orderId");
CREATE INDEX "DeliveryAssignment_riderId_completedAt_idx" ON "DeliveryAssignment"("riderId","completedAt");
CREATE INDEX "OrderStatusHistory_orderId_createdAt_idx" ON "OrderStatusHistory"("orderId","createdAt");
ALTER TABLE "DeliveryAssignment" ADD CONSTRAINT "DeliveryAssignment_orderId_fkey" FOREIGN KEY("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DeliveryAssignment" ADD CONSTRAINT "DeliveryAssignment_riderId_fkey" FOREIGN KEY("riderId") REFERENCES "Rider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_orderId_fkey" FOREIGN KEY("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "OrderStatusHistory" ADD CONSTRAINT "OrderStatusHistory_updatedById_fkey" FOREIGN KEY("updatedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
