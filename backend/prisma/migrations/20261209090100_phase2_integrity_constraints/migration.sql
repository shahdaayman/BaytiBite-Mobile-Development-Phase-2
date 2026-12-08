-- Phase 2 (M-09): database-level business invariants.
--
-- Every constraint is added NOT VALID, so it is enforced for all new and updated rows
-- immediately but does not scan or reject historical rows when the migration runs.
-- The block at the end then validates each constraint ONLY when no existing row
-- violates it. If historical rows do violate one, the migration still succeeds, the
-- constraint stays NOT VALID, and a NOTICE names it. Run
-- `npm run integrity:preflight` to list the affected record IDs, follow the
-- non-destructive remediation plan in SECURITY_REMEDIATION_PHASE2.md, then run
-- `ALTER TABLE ... VALIDATE CONSTRAINT ...` for that constraint.
--
-- No historical order price, total or payment amount is modified by this migration.
-- Constraints that already exist (Review rating and comment length, Payment amount
-- non-negative, Payment initiation state, DeliveryConfig fee and time range) are not
-- duplicated.

-- Cart and order items
ALTER TABLE "CartItem" ADD CONSTRAINT "CartItem_quantity_check" CHECK ("quantity" BETWEEN 1 AND 99) NOT VALID;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_quantity_check" CHECK ("quantity" > 0) NOT VALID;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_unitPrice_check" CHECK ("unitPrice" >= 0) NOT VALID;

-- Catalog
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_price_check" CHECK ("price" >= 0) NOT VALID;
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_featuredRank_check" CHECK ("featuredRank" IS NULL OR "featuredRank" >= 0) NOT VALID;
ALTER TABLE "Meal" ADD CONSTRAINT "Meal_name_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 100) NOT VALID;
ALTER TABLE "Kitchen" ADD CONSTRAINT "Kitchen_name_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 100) NOT VALID;
ALTER TABLE "Category" ADD CONSTRAINT "Category_name_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 80) NOT VALID;

-- Orders: money is stored as whole Egyptian pounds (INTEGER), so arithmetic is exact.
ALTER TABLE "Order" ADD CONSTRAINT "Order_subtotal_check" CHECK ("subtotal" >= 0) NOT VALID;
ALTER TABLE "Order" ADD CONSTRAINT "Order_deliveryFee_check" CHECK ("deliveryFee" >= 0) NOT VALID;
ALTER TABLE "Order" ADD CONSTRAINT "Order_total_check" CHECK ("total" = "subtotal" + "deliveryFee") NOT VALID;
ALTER TABLE "Order" ADD CONSTRAINT "Order_estimate_check" CHECK ("estimatedMinMinutes" > 0 AND "estimatedMaxMinutes" >= "estimatedMinMinutes") NOT VALID;
ALTER TABLE "Order" ADD CONSTRAINT "Order_status_check" CHECK ("status" IN ('Confirmed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled')) NOT VALID;
ALTER TABLE "Order" ADD CONSTRAINT "Order_payment_check" CHECK ("payment" IN ('Cash on delivery', 'Card')) NOT VALID;

-- Payments
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$') NOT VALID;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_paid_confirmed_check" CHECK ("status" <> 'PAID' OR "confirmedAt" IS NOT NULL) NOT VALID;

-- Delivery
ALTER TABLE "Rider" ADD CONSTRAINT "Rider_name_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 100) NOT VALID;
ALTER TABLE "DeliveryAssignment" ADD CONSTRAINT "DeliveryAssignment_completion_check" CHECK ("completedAt" IS NULL OR "completedAt" >= "assignedAt") NOT VALID;
ALTER TABLE "Address" ADD CONSTRAINT "Address_coordinates_check" CHECK (("latitude" IS NULL AND "longitude" IS NULL) OR ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)) NOT VALID;

-- Reviews (rating and comment length already constrained)
ALTER TABLE "ReviewModeration" ADD CONSTRAINT "ReviewModeration_reason_check" CHECK (char_length(btrim("reason")) BETWEEN 1 AND 500) NOT VALID;

-- Support
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_subject_check" CHECK (char_length(btrim("subject")) BETWEEN 4 AND 120) NOT VALID;
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_category_check" CHECK ("category" IN ('ACCOUNT_AUTHENTICATION', 'ORDERS', 'DELIVERY', 'PAYMENTS', 'MEAL_QUALITY', 'APPLICATION_ISSUE', 'OTHER')) NOT VALID;
ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_resolved_check" CHECK ("status" <> 'RESOLVED' OR "resolvedAt" IS NOT NULL) NOT VALID;
ALTER TABLE "SupportMessage" ADD CONSTRAINT "SupportMessage_length_check" CHECK (char_length(btrim("message")) BETWEEN 2 AND 2000) NOT VALID;
ALTER TABLE "FrequentlyAskedQuestion" ADD CONSTRAINT "FrequentlyAskedQuestion_displayOrder_check" CHECK ("displayOrder" BETWEEN 0 AND 10000) NOT VALID;
ALTER TABLE "FrequentlyAskedQuestion" ADD CONSTRAINT "FrequentlyAskedQuestion_content_check" CHECK (char_length(btrim("question")) BETWEEN 5 AND 250 AND char_length(btrim("answer")) BETWEEN 5 AND 3000 AND char_length(btrim("category")) BETWEEN 2 AND 80) NOT VALID;

-- Accounts and one-time codes
ALTER TABLE "User" ADD CONSTRAINT "User_sessionVersion_check" CHECK ("sessionVersion" >= 0) NOT VALID;
ALTER TABLE "EmailVerificationChallenge" ADD CONSTRAINT "EmailVerificationChallenge_attempts_check" CHECK ("failedAttempts" >= 0) NOT VALID;
ALTER TABLE "PasswordResetChallenge" ADD CONSTRAINT "PasswordResetChallenge_attempts_check" CHECK ("failedAttempts" >= 0) NOT VALID;

-- Validate each constraint only when no existing row violates it.
DO $$
DECLARE
  item RECORD;
  violations BIGINT;
BEGIN
  FOR item IN
    SELECT c.conrelid::regclass AS table_name, c.conname AS constraint_name, pg_get_constraintdef(c.oid) AS definition
    FROM pg_constraint c
    WHERE c.contype = 'c' AND NOT c.convalidated
      AND c.conname IN (
        'CartItem_quantity_check', 'OrderItem_quantity_check', 'OrderItem_unitPrice_check', 'Meal_price_check',
        'Meal_featuredRank_check', 'Meal_name_check', 'Kitchen_name_check', 'Category_name_check',
        'Order_subtotal_check', 'Order_deliveryFee_check', 'Order_total_check', 'Order_estimate_check',
        'Order_status_check', 'Order_payment_check', 'Payment_currency_check', 'Payment_paid_confirmed_check',
        'Rider_name_check', 'DeliveryAssignment_completion_check', 'Address_coordinates_check',
        'ReviewModeration_reason_check', 'SupportTicket_subject_check', 'SupportTicket_category_check',
        'SupportTicket_resolved_check', 'SupportMessage_length_check', 'FrequentlyAskedQuestion_displayOrder_check',
        'FrequentlyAskedQuestion_content_check', 'User_sessionVersion_check',
        'EmailVerificationChallenge_attempts_check', 'PasswordResetChallenge_attempts_check')
  LOOP
    EXECUTE format('SELECT count(*) FROM %s WHERE NOT (%s)', item.table_name,
      regexp_replace(regexp_replace(item.definition, '^CHECK \((.*)\)( NOT VALID)?$', '\1'), ' NOT VALID$', ''))
      INTO violations;
    IF violations = 0 THEN
      EXECUTE format('ALTER TABLE %s VALIDATE CONSTRAINT %I', item.table_name, item.constraint_name);
    ELSE
      RAISE NOTICE 'Constraint % on % left NOT VALID: % existing row(s) violate it. Run the integrity preflight report.',
        item.constraint_name, item.table_name, violations;
    END IF;
  END LOOP;
END $$;
