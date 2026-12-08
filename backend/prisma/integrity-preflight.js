// Read-only integrity report for the Phase 2 database constraints (M-09).
//
// Usage: npm run integrity:preflight
//
// Before the Phase 2 migration is applied it evaluates every proposed rule against
// the current data. After the migration it reports the constraints that were left
// NOT VALID because historical rows violate them. Only record identifiers and the
// rule name are printed: no names, emails, phone numbers, addresses or message text.
// Nothing is modified.
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

export const RULES = [
  ['CartItem_quantity_check', 'CartItem', `"quantity" BETWEEN 1 AND 99`, `"userId" || ':' || "mealId"`],
  ['OrderItem_quantity_check', 'OrderItem', `"quantity" > 0`, `"orderId" || ':' || "mealId"`],
  ['OrderItem_unitPrice_check', 'OrderItem', `"unitPrice" >= 0`, `"orderId" || ':' || "mealId"`],
  ['Meal_price_check', 'Meal', `"price" >= 0`, `"id"`],
  ['Meal_featuredRank_check', 'Meal', `"featuredRank" IS NULL OR "featuredRank" >= 0`, `"id"`],
  ['Meal_name_check', 'Meal', `char_length(btrim("name")) BETWEEN 1 AND 100`, `"id"`],
  ['Kitchen_name_check', 'Kitchen', `char_length(btrim("name")) BETWEEN 1 AND 100`, `"id"`],
  ['Category_name_check', 'Category', `char_length(btrim("name")) BETWEEN 1 AND 80`, `"name"`],
  ['Order_subtotal_check', 'Order', `"subtotal" >= 0`, `"id"`],
  ['Order_deliveryFee_check', 'Order', `"deliveryFee" >= 0`, `"id"`],
  ['Order_total_check', 'Order', `"total" = "subtotal" + "deliveryFee"`, `"id"`],
  [
    'Order_estimate_check',
    'Order',
    `"estimatedMinMinutes" > 0 AND "estimatedMaxMinutes" >= "estimatedMinMinutes"`,
    `"id"`,
  ],
  [
    'Order_status_check',
    'Order',
    `"status" IN ('Confirmed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled')`,
    `"id"`,
  ],
  ['Order_payment_check', 'Order', `"payment" IN ('Cash on delivery', 'Card')`, `"id"`],
  ['Payment_currency_check', 'Payment', `"currency" ~ '^[A-Z]{3}$'`, `"id"`],
  ['Payment_paid_confirmed_check', 'Payment', `"status" <> 'PAID' OR "confirmedAt" IS NOT NULL`, `"id"`],
  ['Rider_name_check', 'Rider', `char_length(btrim("name")) BETWEEN 1 AND 100`, `"id"`],
  [
    'DeliveryAssignment_completion_check',
    'DeliveryAssignment',
    `"completedAt" IS NULL OR "completedAt" >= "assignedAt"`,
    `"id"`,
  ],
  [
    'Address_coordinates_check',
    'Address',
    `("latitude" IS NULL AND "longitude" IS NULL) OR ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180)`,
    `"id"`,
  ],
  [
    'ReviewModeration_reason_check',
    'ReviewModeration',
    `char_length(btrim("reason")) BETWEEN 1 AND 500`,
    `"id"`,
  ],
  ['SupportTicket_subject_check', 'SupportTicket', `char_length(btrim("subject")) BETWEEN 4 AND 120`, `"id"`],
  [
    'SupportTicket_category_check',
    'SupportTicket',
    `"category" IN ('ACCOUNT_AUTHENTICATION', 'ORDERS', 'DELIVERY', 'PAYMENTS', 'MEAL_QUALITY', 'APPLICATION_ISSUE', 'OTHER')`,
    `"id"`,
  ],
  [
    'SupportTicket_resolved_check',
    'SupportTicket',
    `"status" <> 'RESOLVED' OR "resolvedAt" IS NOT NULL`,
    `"id"`,
  ],
  [
    'SupportMessage_length_check',
    'SupportMessage',
    `char_length(btrim("message")) BETWEEN 2 AND 2000`,
    `"id"`,
  ],
  [
    'FrequentlyAskedQuestion_displayOrder_check',
    'FrequentlyAskedQuestion',
    `"displayOrder" BETWEEN 0 AND 10000`,
    `"id"`,
  ],
  [
    'FrequentlyAskedQuestion_content_check',
    'FrequentlyAskedQuestion',
    `char_length(btrim("question")) BETWEEN 5 AND 250 AND char_length(btrim("answer")) BETWEEN 5 AND 3000 AND char_length(btrim("category")) BETWEEN 2 AND 80`,
    `"id"`,
  ],
  ['User_sessionVersion_check', 'User', `"sessionVersion" >= 0`, `"id"`],
  [
    'EmailVerificationChallenge_attempts_check',
    'EmailVerificationChallenge',
    `"failedAttempts" >= 0`,
    `"id"`,
  ],
  ['PasswordResetChallenge_attempts_check', 'PasswordResetChallenge', `"failedAttempts" >= 0`, `"id"`],
];

const REMEDIATION = {
  Order_total_check:
    'Do not change the stored total: it is what the customer was charged. For orders created before subtotal/deliveryFee were recorded, derive the historical subtotal from OrderItem (quantity × unitPrice) and record it after business sign-off, or leave the constraint NOT VALID and document the legacy range.',
  Payment_paid_confirmed_check:
    'Look up the confirmation time in the provider dashboard or cash collection records and record it; do not change the payment status or amount.',
  SupportTicket_resolved_check:
    'Record the resolution time from the support history (latest administrator message or status change). Do not change the ticket status.',
};

const SAMPLE_LIMIT = 20;

export async function integrityReport(db) {
  const results = [];
  for (const [name, table, rule, key] of RULES) {
    const [{ count }] = await db.$queryRawUnsafe(
      `SELECT count(*)::int AS count FROM "${table}" WHERE NOT (${rule})`,
    );
    const sample = count
      ? (
          await db.$queryRawUnsafe(
            `SELECT (${key})::text AS id FROM "${table}" WHERE NOT (${rule}) ORDER BY 1 LIMIT ${SAMPLE_LIMIT}`,
          )
        ).map((row) => row.id)
      : [];
    results.push({ constraint: name, table, violations: count, sampleIds: sample });
  }
  const states = await db.$queryRawUnsafe(
    `SELECT conname AS name, convalidated AS validated FROM pg_constraint WHERE contype = 'c' AND conname = ANY($1::text[])`,
    RULES.map((rule) => rule[0]),
  );
  const validated = new Map(states.map((row) => [row.name, row.validated]));
  return results.map((result) => ({
    ...result,
    migrationState: validated.has(result.constraint)
      ? validated.get(result.constraint)
        ? 'VALID'
        : 'NOT VALID'
      : 'NOT YET APPLIED',
    remediation: result.violations
      ? (REMEDIATION[result.constraint] ??
        'Review the listed records with the data owner and correct them through the application or a reviewed, logged script. Do not delete records.')
      : null,
  }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = new PrismaClient();
  try {
    const report = await integrityReport(db);
    const failing = report.filter((row) => row.violations);
    console.log(
      JSON.stringify({ checkedRules: report.length, failingRules: failing.length, results: report }, null, 2),
    );
    process.exitCode = failing.length ? 2 : 0;
  } finally {
    await db.$disconnect();
  }
}
