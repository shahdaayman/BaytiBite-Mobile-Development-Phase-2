# BaytiBite security remediation, Phase 2

Branch: `security/phase2-remediation`, based on `main` at commit `8b84160` (Merge pull request #3).
Nothing has been deployed. No migration has been applied to any shared or production database. All database verification used a disposable local PostgreSQL 16 instance.

## Before you read the table

- **Phase 1 report and original audit not found.** `SECURITY_REMEDIATION_PHASE1.md` and the original security audit are not in the repository or in the project snapshot. Phase 1 work was identified from the code itself: `security.js`, `rateLimits.js`, the `20261208210000_phase1_security` migration, and `tests/securityPhase1.test.cjs`. None of it was changed except where noted below. The finding IDs below come from the task description, not from the audit document.
- **Test baseline on `main`.** `main` had 94 automated tests, and 2 of the test files failed because of stale import paths (`../.test-build/validation.js` and `../.test-build/errors.js` instead of `../.test-build/utils/...`). Two files in the project snapshot were missing from `main`: `tests/reviews.test.cjs` (10 tests) and `BaytiBite_Backend_Tests.postman_collection.json`. I fixed the two paths and restored both files. That gives the expected baseline of 104 passing tests.
- **Formatting.** The compressed backend modules were run through Prettier with no behaviour changes (L-03). The 104 baseline tests passed unchanged immediately afterwards. This formatting accounts for most of the line count in the backend diff.

## Findings

| Finding ID | Original finding | Implemented remediation | Modified files | Verification evidence | Remaining risk | Status |
|---|---|---|---|---|---|---|
| M-07 | Unbounded queries and responses on growing collections | Shared cursor (keyset) pagination in `pagination.js`. Default page is 20 rows, maximum is 50, and `limit`, `cursor`, search and filter values are validated (400 `INVALID_PAGINATION`). Ordering always ends with `id`, so it is deterministic. Search and filters run in the database, so they cover the full dataset. Paginated: admin orders, customers, meals, kitchens, reviews, payments and support tickets; customer order history (new `GET /orders`), payment history, meal reviews, eligible reviews, support tickets, support messages (latest 50 inline plus an older-messages endpoint), and published and admin FAQs. `/state` now embeds only the 20 most recent orders and returns `hasMoreOrders`. Payment statistics and catalog ratings, popularity and completed-order counts are now database aggregates and no longer load every row. A bounded `GET /admin/kitchens/options` (200 maximum, `truncated` flag) feeds the meal-form picker. Composite indexes back each ordering. The frontend has a `usePaginatedList` hook, "Load more" footers, debounced server-side search, and retained loading, empty, error and retry states. If a later page fails, the records already shown stay visible. | `backend/src/pagination.js` (new), `admin.js`, `delivery.js`, `features.js`, `payments.js`, `reviews.js`, `support.js`, `catalog.js`, `server.js`, `schema.prisma`, migration `20261209090000`; `src/services/*`, `src/viewmodels/usePaginatedList.ts`, `useDebouncedValue.ts`, 14 list ViewModels and screens, `src/components/ui.tsx` | Unit tests: limit and cursor validation, tampered cursors, keyset conditions, a 23-row walk with identical timestamps and no gaps or repeats. Integration tests: 47 customers with identical `createdAt` walked in pages of 10 with no repeats and a stable order across runs; status filter and search find records beyond page one; customer history filter; `/state` bounded to 20; payment statistics equal database aggregates; `/catalog` output identical to the original in-memory functions. | `contains` search is not index-backed (a trigram index would be needed at large scale). Support tickets are ordered by last activity, so a ticket updated while an administrator is paging can move above the cursor; it reappears on refresh. Categories and riders are still returned whole because administrators curate them and they stay small. The catalog meal list is not paginated, because client-side search needs the whole menu. | Remediated |
| M-09 | Missing database integrity constraints | 29 new CHECK constraints covering cart and order quantities, unit and meal prices, featured rank, order subtotal, fee and `total = subtotal + deliveryFee`, delivery estimate range, order status and payment label, payment currency, `PAID` requiring `confirmedAt`, rider name, assignment completion order, address coordinates, moderation reason, ticket subject, category and `RESOLVED` requiring `resolvedAt`, message length, FAQ display order and content, session version and OTP attempt counters. Existing constraints (review rating and comment, payment amount ≥ 0, payment initiation state, delivery config) are not duplicated. Each constraint is added `NOT VALID` and is validated only if no existing row breaks it, so historical rows are never rewritten and deployment never fails on legacy data. `npm run integrity:preflight` is a read-only report that prints only the rule, the count and record IDs, with a non-destructive remediation plan for each rule. The API maps CHECK violations to 409 `INTEGRITY_CONSTRAINT` without echoing row contents. Backend validation of featured rank now matches the constraint. | Migration `20261209090100_phase2_integrity_constraints`, `backend/prisma/integrity-preflight.js` (new), `backend/src/dbErrors.js` (new), `server.js`, `admin.js`, `backend/package.json` | Migration applied to a disposable database that held a legacy order with `subtotal 0, fee 20, total 150`. The migration succeeded; `Order_total_check` stayed NOT VALID and every other constraint validated. A new invalid order was rejected. The preflight listed exactly `legacy-order`. Integration tests confirm rejection of zero cart quantity, negative price, a mismatched total, negative FAQ order, `RESOLVED` without `resolvedAt` and a blank message. A clean 13-migration deploy on an empty database succeeded. | **Monetary type:** amounts are `INTEGER` whole Egyptian pounds, and Paymob amounts are derived as `amount × 100`. Arithmetic is exact, but piastre prices cannot be represented; moving to `amount_cents` would be a separate, planned migration. **Legacy rows:** while a constraint stays NOT VALID, PostgreSQL still checks it when an affected row is *updated*. For example, advancing the status of a legacy order whose total does not equal subtotal plus fee would return 409 until that order is remediated. Run the preflight first. | Requires Deployment Configuration |
| M-12 | Support ticket status races | Status changes use a conditional `UPDATE … WHERE status = <status seen>`. A second administrator receives 409 `TICKET_CONFLICT`, and the client can send `expectedStatus`. A reply is inserted in the same transaction as a conditional update that requires the ticket to still be OPEN or IN_PROGRESS, so a concurrent resolve or close can never be followed by a late message. Customer close is conditional too. `resolvedAt` is set on RESOLVED, cleared on reopen and preserved on CLOSED. Notifications are unchanged. Ticket responses now include backend-derived `actions`, and the apps show a friendly notice and reload on conflict. | `backend/src/support.js`, `src/services/support.ts`, `useAdminSupportViewModel.ts`, `useSupportTicketViewModel.ts`, both ticket screens | Integration: 8 rounds of two administrators changing the same OPEN ticket in parallel; each round has exactly one 200 and one 409, and the stored status and `resolvedAt` match the winner. Stale `expectedStatus` is rejected. `resolvedAt` is preserved through close, and a double close returns 409. In 10 resolve-versus-reply races, no message was stored after resolution; customer and admin replies to a closed ticket return 409. **The parallel-administrator test fails when run against the original `support.js`** and passes with the fix. | In this environment every one of the 10 reply races was won by the resolution, so the "reply commits first" interleaving was not observed. It is covered by row-lock semantics and the unit tests, but not by a reproduced race. | Remediated |
| M-13 | Cascading deletes can erase history | Cascade or SET NULL changed to RESTRICT for order items, payments, payment provider events, reviews (user, meal, order), review moderation, delivery assignments, order status history, support tickets (customer, order) and support messages. The relations from payment and moderation to the acting administrator are now explicit RESTRICT. Customer review deletion is now a soft delete (`Review.deletedAt`): the row and its moderation record are kept and excluded from every public query, rating and order list. Re-reviewing the same item restores the row. The API maps a restricted delete to 409 `HISTORY_PROTECTED`. No account-deletion feature was added and no records were removed. Personal non-historical data (cart, favourites, addresses, sessions, OTP challenges, preferences) still cascades from `User`. | `schema.prisma`, migration `20261209090000`, `reviews.js`, `catalog.js`, `features.js`, `admin.js`, `dbErrors.js`, admin reviews screen | Integration: a deleted review keeps its row and moderation record, disappears from the public list and can no longer be edited (404). Deleting an order that has items, a ticket that has messages, or a customer with orders fails with P2003. Prisma `migrate diff` reports no drift. | **Privacy and legal:** RESTRICT means a customer row with orders, reviews or tickets cannot be deleted. Any future erasure request must be handled by anonymising the `User` personal fields (name, email, phone, password hash) while keeping financial and order records, after confirming retention periods under Egypt's Personal Data Protection Law (Law 151 of 2020) and tax record-keeping rules. Soft-deleted review text is still stored; a purge or anonymisation schedule should be decided. | Requires Deployment Configuration |
| L-02 | Unused AsyncStorage dependency | `src/services/storage.ts` had no importers anywhere in `app/`, `src/` or the tests. The file and `@react-native-async-storage/async-storage` were removed and the lockfile was updated. There were no documentation references to clean up. Authentication still uses Expo SecureStore only. | `src/services/storage.ts` (deleted), `package.json`, `package-lock.json` | Repository-wide search found no remaining references. Typecheck passes and Android and iOS bundles build. | None | Remediated |
| L-03 | MVVM violations, duplicated rules, compressed backend | Duplicated workflow rules moved to the backend: the support transition map and the reply and close rules come from ticket `actions`, and the order "next status", rider assignability and awaiting-payment state come from order `actions`. Direct session operation removed from a View (admin "More" logout now goes through `useAdminMoreViewModel`). Repository and catalog lookups removed from Views (support-create related orders, review screen meal lookup). Meal, kitchen and FAQ form state moved from screens into their ViewModels. Order tracking polls `GET /orders/:id` instead of reloading all of `/state`. The root layout reuses `roleRouting.ts` instead of inline role checks. Unused frontend `reviewService.eligible` and the `EligibleReviewItem` type removed. Backend modules reformatted. No global ViewModel was introduced and the screen layouts are unchanged. | `app/(admin)/*.tsx`, `app/support-*.tsx`, `app/review.tsx`, `app/_layout.tsx`, `src/viewmodels/*`, `src/models/types.ts`, `backend/src/*.js` | Typecheck passes; 119 unit tests and 14 integration tests pass; Android and iOS export succeed. | `useAdminProfileViewModel` still calls `api('/me')` directly rather than through a feature service. Several frontend files remain on single long lines (formatting only). The backend `GET /reviews/eligible` endpoint is kept, paginated, for API compatibility, although the app no longer calls it. | Partially Remediated |
| L-05 | Image URLs not validated | `imageUrl.js` rejects anything that is not `https:`, embedded credentials, non-443 ports, control characters and backslashes, more than 1000 characters, `localhost` and `.local`, `.internal`, `.lan` and `.home.arpa` names, single-label hosts, and loopback, private, link-local, CGNAT, multicast and reserved IPv4 and IPv6 addresses, including IPv4-mapped IPv6 and integer or hex IPv4 forms (normalised by the WHATWG URL parser). Optional `IMAGE_ALLOWED_HOSTS` supports exact hosts and `.suffix` entries. The server never fetches the URL. It is applied to meal image and kitchen avatar and banner on create and update; existing records are not rewritten. The app's `RemoteImage` shows a neutral placeholder for missing, non-HTTPS or failed images, never a substitute photo, and admin forms give an early client-side hint. | `backend/src/imageUrl.js` (new), `admin.js`, `backend/.env.example`, `src/components/ui.tsx`, `src/utils/validation.ts`, home, kitchen, review and meal screens | Unit: 26 malicious or malformed inputs rejected, including `https://2130706433/`, `https://0x7f.1/`, `169.254.169.254`, `[::ffff:127.0.0.1]` and `[fd00::1]`; allowlist exact and suffix matching, including a look-alike host. Integration: 8 bad URLs return 400 `INVALID_IMAGE_URL` via the API, a valid Unsplash URL is accepted, and a PATCH to a private address is rejected. | Validation checks only the host name and does not resolve DNS, so a public name that resolves to a private address is not caught. This matters only if a server-side fetcher is ever added. The allowlist is empty by default. Requirements for future storage are in [Future image storage](#future-image-storage). | Remediated (set `IMAGE_ALLOWED_HOSTS` in production) |
| DEP-FE | Frontend dependency advisories | Upgraded within existing semver ranges, with no overrides: `cross-spawn` 7.0.6 → 7.1.2, `ws` 7.5.13 → 7.5.14, `terser` 5.51.2 → 5.51.4. Expo stays on SDK 58 (`expo` 58.1.1, `react-native` 0.88.1). `minimatch` was not overridden: the fix exists only in 11.0.8+, `@expo/fingerprint@0.22.0` requires `^10.2.6`, and no 10.x release is patched, so compatibility of a major override is not established. | `package.json`, `package-lock.json` | `npm audit` went from 6 findings (1 critical, 1 high, 4 moderate) to 3 moderate. `npx expo install --check` reports "Dependencies are up to date". `expo export` builds Android and iOS. | `minimatch` GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 through `expo › @expo/fingerprint`. Fingerprint runs at build time over project-controlled glob patterns, so it is not reachable from app users. The only offered fix is a downgrade to SDK 52, which is excluded. **Expo Doctor was not run** (see Verification results). | Partially Remediated |
| DEP-PRISMA | Four high Prisma-related advisories | Patched within Prisma 6: `@prisma/client` and `prisma` 6.19.1 → 6.19.3 (pinned exactly, kept in step). This moves `effect` to 3.21.0, which clears GHSA-38f7-945m-qr2g. No major upgrade and no suppression. See [Prisma dependency assessment](#prisma-dependency-assessment). | `backend/package.json`, `backend/package-lock.json` | `prisma generate`, `validate` and `migrate diff` are clean; all unit and integration tests pass on 6.19.3. The API was started and served `/health` and `/catalog` after physically deleting `prisma`, `@prisma/config`, `effect` and `deepmerge-ts` from a production install. | `effect` GHSA-7589-6fvf-x4pw and `deepmerge-ts` GHSA-ggr8-5vv4-36mx remain; `npm audit` still counts 4 high because `prisma` and `@prisma/config` are reported through them. They are CLI-only and not reachable at runtime. | Deferred |

## Dependency audit, before and after

| Package | Command | Before (`main`) | After |
|---|---|---|---|
| Frontend | `npm audit` | 6 (critical 1, high 1, moderate 4): cross-spawn, ws, terser, minimatch, @expo/fingerprint, expo | 3 moderate: minimatch, @expo/fingerprint, expo |
| Frontend | `npm audit --omit=dev` | same 6 | same 3 |
| Backend | `npm audit` | 4 high: prisma, @prisma/config, deepmerge-ts, effect (3 advisories) | 4 high: same packages (2 advisories) |
| Backend | `npm audit --omit=dev` | same 4 | same 4 |

Advisories checked: cross-spawn GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh and GHSA-w3gc-668g-rf8f (fixed in 7.1.1); ws GHSA-37g9-w4hg-h9qr (fixed in 7.5.14); terser GHSA-6jpm-p5cq-9q44 (fixed in 5.51.3); minimatch GHSA-g3hv-75wg-m249 and GHSA-c859-jr93-m5j4 (fixed in 11.0.8+ only); effect GHSA-38f7-945m-qr2g (fixed in 3.20.0) and GHSA-7589-6fvf-x4pw (≤3.22.0, open within Prisma 6); deepmerge-ts GHSA-ggr8-5vv4-36mx (<8.0.0). Installed and available versions were read from the npm registry with `npm view`. `npm audit fix --force` was not run.

`npm outdated` highlights (none applied, all outside this task's scope): frontend `react-native` 0.88.2, `react-native-reanimated` 4.8.1, `typescript` 7.0.2, `tailwindcss` 4.3.5; backend `@prisma/client` 7.10.1, `dotenv` 18, `rate-limit-redis` 6, `helmet` 8.3.1.

## Prisma dependency assessment

- **Reachable at Express runtime?** No. Nothing in `@prisma/client` or the generated client imports `@prisma/config`, `effect` or `deepmerge-ts`. With those packages and the `prisma` CLI deleted from a production install, the API started, ran queries and served `/health` and `/catalog`.
- **Present in a production-only install?** Yes, today. `prisma` is an optional peer of `@prisma/client`, and the lockfile does not mark it dev-only, so `npm ci --omit=dev` (and `--omit=peer`) still installs it and its dependencies. That is why `npm audit --omit=dev` still reports them.
- **Compatible patches in Prisma 6?** Partly. 6.19.3 is the last 6.x release and has been applied. It fixes one `effect` advisory. The `effect` ReDoS advisory (fixed only after 3.22.0) and `deepmerge-ts` (fixed only in 8.x) have no Prisma 6 release.
- **Can the CLI be isolated?** Yes, at the deployment level. Use a multi-stage build: run `prisma generate` and `prisma migrate deploy` in a build or migration stage that has the CLI, then copy `node_modules/.prisma` into a runtime image built with `npm ci --omit=dev` from which `node_modules/prisma`, `node_modules/@prisma/config`, `node_modules/effect` and `node_modules/deepmerge-ts` are removed. The run above verifies that this layout works.
- **Would Prisma 7 resolve it?** `npm audit` names `prisma@7.10.1` as the fix.
- **Breaking changes in a major upgrade** (from the registry metadata and Prisma's published v7 changes; confirm against the official upgrade guide before starting): Prisma 7 requires Node `^20.19`, `^22.12` or `>=24`. It moves datasource configuration into `prisma.config.ts`, uses the new `prisma-client` generator with an explicit output path instead of `node_modules/.prisma`, requires a driver adapter for PostgreSQL (for example `@prisma/adapter-pg`), changes how `.env` files are loaded, and needs updated imports. `@prisma/client` and `prisma` must move together.
- **Separate upgrade plan:**
  1. Branch and upgrade both packages to 7.x.
  2. Add `prisma.config.ts` and the PostgreSQL adapter.
  3. Update the client import paths in `server.js`, the seed scripts and the tests.
  4. Run `prisma migrate diff` to confirm no schema drift.
  5. Run the 119 unit tests, the 14 integration tests and the Postman collection against a disposable database.
  6. Load-test the catalog and payment webhook paths.
  7. Deploy behind a feature freeze.

  The residual risk until then: ReDoS and stack exhaustion in tooling that runs only when a developer or the deploy pipeline invokes the Prisma CLI against project-controlled configuration.

## New migrations

| Migration | Contents | Destructive? |
|---|---|---|
| `20261209090000_phase2_retention_and_pagination_indexes` | Recreates 13 foreign keys as RESTRICT, adds nullable `Review.deletedAt`, and adds 16 composite indexes for pagination | No. No rows changed. Index builds lock writes briefly on large tables. |
| `20261209090100_phase2_integrity_constraints` | 29 CHECK constraints added NOT VALID, then validated only where no row violates them (a NOTICE names any that are skipped) | No. Never fails on legacy data. |

Neither migration has been applied to any shared database.

## Dependencies

- **Removed:** `@react-native-async-storage/async-storage`.
- **Updated:** `cross-spawn` 7.1.2, `ws` 7.5.14, `terser` 5.51.4 (all transitive), `@prisma/client` and `prisma` 6.19.3.
- **Added:** none. No npm overrides.

## API contract changes

All list endpoints now return `{ items, nextCursor }` and accept `limit` (1–50, default 20) and `cursor`. Invalid values return 400 with `code: "INVALID_PAGINATION"`.

| Endpoint | Change |
|---|---|
| `GET /admin/orders` | Array → page. New `status`, `search` and `assignment=unassigned` filters. Each order has `actions {nextStatus, canAssignRider, awaitingPayment}`. |
| `GET /admin/customers`, `/admin/meals`, `/admin/kitchens` | Array → page. New `search`. |
| `GET /admin/kitchens/options` | New. Returns `{items:[{id,name}], truncated}`, up to 200 entries. |
| `GET /admin/reviews` | Array → page. New `visibility=VISIBLE\|MODERATED\|DELETED`. Items include `deletedAt`. |
| `GET /admin/payments` | `{statistics, payments}` → `{statistics, items, nextCursor}`. New `status` and `search`. Statistics always cover all payments. |
| `GET /payments/history`, `/meals/:mealId/reviews`, `/support/faqs`, `/admin/support/faqs`, `/support/tickets` | Array → page. |
| `GET /reviews/eligible` | Array → page (one page = up to `limit` delivered orders, flattened to meal entries). |
| `GET /admin/support/tickets` | `{summary, tickets}` → `{summary, items, nextCursor}`. |
| `GET /orders` | New. Customer order history, with `filter=ONGOING\|DELIVERED`. Each order includes its non-deleted `reviews`. |
| `GET /state` | `orders` limited to the 20 most recent. New `hasMoreOrders`. |
| `GET /support/tickets/:id`, `/admin/support/tickets/:id` | Latest 50 messages in reading order, plus `olderMessagesCursor` and `actions`. |
| `GET /support/tickets/:id/messages`, `/admin/support/tickets/:id/messages` | New. Older messages, page size up to 50. |
| `PATCH /admin/support/tickets/:id/status` | Optional `expectedStatus`. 409 `TICKET_CONFLICT` on a race or stale view. Returns ticket detail. |
| `POST /support/tickets/:id/close`, `POST …/messages` (both roles) | 409 when the ticket changed concurrently. Responses return ticket detail with `actions`. |
| `DELETE /reviews/:id` | Soft delete (same response). A later `POST /reviews` for the same item restores the row. |
| `POST`/`PATCH /admin/meals`, `/admin/kitchens` | Image fields return 400 `INVALID_IMAGE_URL` for unsafe URLs. Negative `featuredRank` is rejected. |
| Any write | 409 `INTEGRITY_CONSTRAINT` or `HISTORY_PROTECTED` instead of a 500 for database constraint failures. |

The Postman collection was updated: the "Published FAQs" and "Admin support queue" assertions now expect pages, "Resolve support ticket" sends `expectedStatus`, and a new folder, "Phase 2 — pagination, integrity and concurrency", holds 15 requests.

## Compatibility

- These are breaking response-shape changes. The mobile app in this branch is updated to match, but an older app build pointed at the new API will not render the affected lists. Release the API and the app together.
- No Expo or React Native upgrade was made, no Prisma major upgrade, and no database reset or reseed.
- Phase 1 controls (CORS, Helmet, Nodemailer hardening, admin provisioning, atomic Paymob initiation, Redis rate limiting, enumeration resistance, JWT session revocation, sanitised logging, production config validation, graceful shutdown) are untouched. The integration suite re-checked authorisation and session revocation.

## Required migration commands

Run these against a backup-protected database, in this order:

```bash
cd backend
# 1. Read-only: list existing rows that break any new rule (IDs only).
npm run integrity:preflight
# 2. Check pending migrations.
npx prisma migrate status
# 3. Apply (production uses deploy, never migrate dev or reset).
npx prisma migrate deploy
npx prisma generate
# 4. Re-run the report: every rule should now read VALID, or be listed with its record IDs.
npm run integrity:preflight
# 5. After a NOT VALID rule's records are remediated (see the report's plan):
#    psql -c 'ALTER TABLE "Order" VALIDATE CONSTRAINT "Order_total_check";'
```

## Production deployment requirements

- Set `IMAGE_ALLOWED_HOSTS` to the real image hosts.
- Ship the API and the mobile app together, because of the contract changes above.
- Build the runtime image without the Prisma CLI, as described in the Prisma assessment, and run migrations from a separate job.
- Take a database backup before step 3. The FK swap and index creation briefly lock the affected tables, so apply in a low-traffic window.
- Keep the Phase 1 deployment requirements: `REDIS_URL`, `TRUST_PROXY_HOPS`, CORS origins and secrets.

## Future image storage

- Store uploads in object storage (for example S3, R2 or GCS) behind a CDN host listed in `IMAGE_ALLOWED_HOSTS`.
- Issue upload URLs server-side: short-lived, pre-signed, with content-type and size limits.
- Store object keys rather than administrator-typed URLs, and verify the image type after upload.
- Keep the rule that the API never fetches arbitrary administrator URLs. If thumbnails are ever generated server-side, resolve DNS and re-apply the private-address checks to the resolved address before fetching.

## Remaining vulnerabilities

- `minimatch` (2 moderate, build-time Expo tooling).
- `effect` ReDoS and `deepmerge-ts` stack exhaustion (Prisma CLI only).
- No DNS-resolution check on image hosts.
- Non-indexed `contains` search.
- Legacy rows that break a new constraint block updates to those rows until they are remediated.

## Remaining manual tests

- Run Expo Doctor (`npx expo-doctor`) on a developer machine.
- On Android and iOS devices: scroll and "Load more" on every list, search while a page is loading, and retry after an airplane-mode failure on page two.
- Two administrators changing the same ticket from two phones.
- Image placeholders for a broken URL.
- Run the full Postman collection with newman against a staging copy of the real database.
- Run `npm run integrity:preflight` against the team database and review its output.
- Run the Paymob webhook and card checkout in Paymob test mode. Not exercised here.

## Verification results

All results below are from this session (Node 22.23.5, PostgreSQL 16 disposable instance):

| Check | Result |
|---|---|
| `npm run typecheck` | Pass (exit 0) |
| `npm test` | 119 tests, 119 pass, 0 fail (104 baseline + 15 new) |
| `npm run test:integration` (`INTEGRATION_DATABASE_URL` set) | 14 tests, 14 pass, 0 fail |
| `npx expo install --check` | "Dependencies are up to date" |
| Expo Doctor | **Not run.** The session's safety controls blocked downloading and executing the unpinned `expo-doctor@latest` package. Run it locally. |
| `npx expo export --platform android` / `ios` | Both succeed (Hermes bundles, about 4.4 MB each) |
| `npx prisma format` / `validate` / `generate` | Pass (client v6.19.3) |
| `prisma migrate diff` (migrations vs. schema) | No drift (exit 0) |
| `prisma migrate deploy` on an empty database | 13 migrations applied |
| `prisma migrate deploy` on the Phase 1 state with a legacy violating row | Applied; `Order_total_check` left NOT VALID as designed |
| `node --check` on every backend source and Prisma script | Pass |
| Postman collection JSON parse | Valid |
| `npm audit` / `--omit=dev`, frontend and backend | See [Dependency audit, before and after](#dependency-audit-before-and-after) |
