CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
CREATE TABLE "SupportTicket" ("id" TEXT NOT NULL,"customerId" TEXT NOT NULL,"orderId" TEXT,"subject" TEXT NOT NULL,"category" TEXT NOT NULL,"status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,"resolvedAt" TIMESTAMP(3),CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id"));
CREATE TABLE "SupportMessage" ("id" TEXT NOT NULL,"ticketId" TEXT NOT NULL,"senderId" TEXT NOT NULL,"message" TEXT NOT NULL,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,CONSTRAINT "SupportMessage_pkey" PRIMARY KEY ("id"));
CREATE TABLE "FrequentlyAskedQuestion" ("id" TEXT NOT NULL,"question" TEXT NOT NULL,"answer" TEXT NOT NULL,"category" TEXT NOT NULL,"displayOrder" INTEGER NOT NULL DEFAULT 0,"published" BOOLEAN NOT NULL DEFAULT true,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "FrequentlyAskedQuestion_pkey" PRIMARY KEY ("id"));
CREATE INDEX "SupportTicket_customerId_createdAt_idx" ON "SupportTicket"("customerId", "createdAt");
CREATE INDEX "SupportTicket_status_updatedAt_idx" ON "SupportTicket"("status", "updatedAt");
CREATE INDEX "SupportTicket_orderId_idx" ON "SupportTicket"("orderId");
CREATE INDEX "SupportMessage_ticketId_createdAt_idx" ON "SupportMessage"("ticketId", "createdAt");
CREATE INDEX "SupportMessage_senderId_idx" ON "SupportMessage"("senderId");
CREATE INDEX "FrequentlyAskedQuestion_published_displayOrder_idx" ON "FrequentlyAskedQuestion"("published", "displayOrder");
CREATE INDEX "FrequentlyAskedQuestion_category_displayOrder_idx" ON "FrequentlyAskedQuestion"("category", "displayOrder");
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
INSERT INTO "FrequentlyAskedQuestion" ("id","question","answer","category","displayOrder","published","createdAt","updatedAt") VALUES
('10000000-0000-4000-8000-000000000001','How do I register an account?','Choose Sign Up, enter your name, email, phone number and a strong password, then verify your email using the code sent to you.','Account',10,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000002','How do I verify my email?','Enter the six-digit verification code sent after registration. Codes expire after five minutes and can be resent after the cooldown.','Account',20,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000003','How do I recover my password?','Use Forgot password on the login screen, verify the reset code, and create a new strong password.','Account',30,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000004','How do I place an order?','Add available meals to your cart, select a saved delivery address and payment method, review the total, and confirm checkout.','Orders',40,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000005','How do delivery addresses work?','Save an address in My addresses, then select it during checkout. Orders can only use an address saved to your account.','Delivery',50,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000006','How are delivery fees and estimates calculated?','BaytiBite shows the current server-configured delivery fee and estimated delivery range before checkout.','Delivery',60,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000007','Can I pay with Cash on Delivery?','Yes. Cash on Delivery is available and payment remains pending until collection is confirmed.','Payments',70,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000008','Is online card payment available?','Online card payment is available only when the payment gateway is configured. If unavailable, choose Cash on Delivery.','Payments',80,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000009','How can I track my order?','Open My orders to view the current order status, status history, delivery estimate and assigned rider details when available. Live GPS tracking is not provided.','Orders',90,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000010','How do ratings and reviews work?','You can rate and review a meal after its order is delivered. Reviews are tied to the customer, meal and order.','Reviews',100,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
('10000000-0000-4000-8000-000000000011','How do I contact support?','Create an in-app support ticket, choose a category, describe the issue, and reply in the ticket conversation.','Support',110,true,CURRENT_TIMESTAMP,CURRENT_TIMESTAMP);
