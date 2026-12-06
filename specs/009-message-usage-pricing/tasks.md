# Tasks: Message usage and pricing

**Input**: Design documents in `/specs/009-message-usage-pricing/` (plan.md, spec.md, research.md, data-model.md, contracts/admin-usage-api.md, quickstart.md)

**Tests**: not requested and the project has no test runner; each story ends with a manual verification task that follows [quickstart.md](quickstart.md).

**Safety rules for every task**: pass `DATABASE_URL` and `DIRECT_URL` from `.env.local` explicitly to every Prisma command and check the datasource line reads `127.0.0.1:54329 / tlaloc_dev` before applying anything (a plain command hits production). Do not run `prisma migrate dev`; write the migration SQL by hand and apply with `migrate deploy` plus explicit env. Use `delivered@resend.dev` for guest emails in local tests. Never print secrets. Nothing in production changes without the owner's explicit approval (T020).

## Format: `[ID] [P?] [Story] Description`
- **[P]** = can run in parallel (different files, no dependency on an unfinished task)

---

## Phase 1: Setup

- [X] T001 Confirm the working tree is on `009-message-usage-pricing`, `tlaloc-dev-pg` is running and `.env.local` points at it. Add `DEV_ADMIN_USERNAME` and `DEV_ADMIN_PASSWORD` (throwaway values) to `.env.local` only, and document both, with empty values and a comment, in `.env.example`.

---

## Phase 2: Foundational (blocks every story)

**Checkpoint**: after this phase the app builds, existing admin logins and sessions still work, and the new store and period helpers exist.

- [X] T002 In `prisma/schema.prisma` add model `MessageUsage` (`id` cuid, `channel` String, `kind` String, `recipients` Int, `unitPriceE4` Int, `sentAt` DateTime default now, `@@index([sentAt])`), model `MessagePricing` (`id` String default "default", `baseFeeCents` Int default 10000, `billingDay` Int default 22, `emailPriceE4`/`telegramPriceE4`/`whatsappPriceE4` Int default 0, `updatedAt`) and `AdminUser.role` String default "admin" (see [data-model.md](data-model.md)). Write `prisma/migrations/<timestamp>_message_usage/migration.sql` by hand (two `CREATE TABLE`, one index, one `ALTER TABLE "AdminUser" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'admin'`; additive only). Apply locally with explicit env, run `prisma generate`, and confirm `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` (explicit env) is empty.
- [X] T003 [P] Create `src/lib/message-usage-period.ts` (pure, no DB): given a billing day 1-28, return the period containing a moment, the period for a start date `YYYY-MM-DD`, its UTC start/end instants (Lisbon midnight via `Intl.DateTimeFormat`, DST-correct), a label like `22 Nov - 21 Dec 2026`, and a list of periods from a first date up to now (newest first). Period id = start date. Day-of-month >= billing day starts this month, otherwise last month.
- [X] T004 Roles in the session: in `src/lib/admin-auth.ts` sign the role into new tokens (`<expiry>.<role>.<hmac of "<role>:<expiry>">`), keep the old two-part token valid as role `admin`, and export `getAdminSessionRole(token)` (`"admin" | "developer" | null`); `verifyAdminSessionToken` keeps working for both. In `src/lib/admin-request.ts` add `getAdminRequestRole()` and `isDeveloperRequest()`. In `src/lib/admin-user-store.ts` make login validation return the account role and add `ensureDeveloperAdmin()` (creates the `DEV_ADMIN_*` user with role `developer` only if both vars are set and the user is missing; never overwrites an account; password hashed like the others). Update `src/app/api/admin/login/route.ts` to call it and to sign the role, and `src/app/api/admin/session/route.ts` to also return `role`.
- [X] T005 Create `src/lib/message-usage-store.ts` (depends on T002, T003): `recordMessageUsage({channel, kind, recipients})` (never throws; reads current pricing; inserts one row with the price for that channel, 0 for tests; logs only channel and a short reason), `getPricing()` (defaults when no row), `savePricing(input)` (validation per [contracts/admin-usage-api.md](contracts/admin-usage-api.md): prices 0-10.0000 EUR with up to 4 decimals, base fee 0-10000.00 with up to 2, billing day 1-28, throws a typed error with a clear message), euro-string helpers (E4 and cents to fixed decimals, exact integer math), and `getPeriodSummary(periodId?)` (grouped by channel, kind and unit price; tests separate and excluded from cost; unit prices used per channel; totals rounded to cents once at the end; list of periods from the first recorded row).

---

## Phase 3: User Story 1 - See how many messages were sent this period (P1) 🎯 MVP

**Goal**: every admin opens a Usage tab and sees real counts per channel and kind for the current billing period, tests separate, WhatsApp at 0 with a note.

**Independent test**: [quickstart.md](quickstart.md) steps 2-5.

- [X] T006 [US1] In `src/lib/notifications.ts` call `recordMessageUsage` right after each successful provider call, without changing results or texts: staff email (`recipients` = number of staff addresses, kind `staff_alert`) and guest "request received" email (kind `guest_request`) inside `deliverReservationEmails` (record per job that fulfilled, not for failed ones); `sendGuestConfirmedEmail` (kind `guest_confirmed`); `postTelegramMessage` (kind `staff_alert`, or `test` when it is the settings test); `sendStaffTestEmail` (kind `test`, `recipients` = addresses); `sendReservationWhatsApp` (guest message kind `guest_request`, team message kind `staff_alert`, one record each after its Twilio call succeeds). Skipped, disabled and failed sends record nothing.
- [X] T007 [P] [US1] Create `src/app/api/admin/message-usage/route.ts`: `GET ?period=YYYY-MM-DD` for any signed-in admin (401 otherwise, 400 "Unknown period"), thin: calls `getPeriodSummary` and returns the shape in the contract with the caller's `role`, `Cache-Control: no-store`.
- [X] T008 [US1] Use the `frontend-design` skill to plan the tab briefly (admin tokens `--a-*`, dense calm layout, status never by colour alone), then add a **Usage** tab: `"usage"` in `TabId`/`TABS` in `src/components/admin-shell.tsx`, the tab id list and render in `src/components/admin-back-office.tsx`, a new `src/components/admin-message-usage.tsx` (fetches the GET route; per channel counts by kind, billable total, tests line; "not set up" note when a channel has no configuration; the notes from FR-013 and FR-014), and `.admin-usage*` styles in `src/app/admin/admin.css`. Read-only for now.
- [X] T009 [US1] Verify locally ([quickstart.md](quickstart.md) 2, 3, 4, 5, 10): booking and confirmation counts, switch off and failed sends not counted, tests separate, no personal data in rows.

---

## Phase 4: User Story 2 - Developer sets prices; everyone sees the total (P1)

**Goal**: the developer edits prices, base fee and billing day; every admin sees the total to invoice; normal admins cannot change anything, even by direct request.

**Independent test**: [quickstart.md](quickstart.md) steps 0, 6, 7, 11.

- [X] T010 [P] [US2] Create `src/app/api/admin/message-usage/pricing/route.ts`: `PUT`, 401 without a session, 403 `{"error":"Developer access required."}` for a normal admin (check with `isDeveloperRequest`), 400 with the store's message on invalid input and nothing saved, 200 with the updated pricing.
- [X] T011 [US2] In `src/components/admin-message-usage.tsx` add the cost lines and the total to invoice (base fee, per channel count × price, total), shown to every admin, and for the `developer` role only an edit form for base fee, billing day and the three unit prices (clear errors, sentence-case English copy, saved message). Normal admins get no controls. Add the note that the base fee and billing day apply to all periods as currently saved.
- [X] T012 [US2] Verify locally ([quickstart.md](quickstart.md) 0, 6, 7, 11): developer vs normal admin views, hand-calculated totals, mixed prices in one period, invalid input rejected, 403 for a direct request by a normal admin, an old-format session cookie still works as a normal admin.

- [X] T019 [US2] Reset usage (FR-017): add `resetMessageUsage()` (delete all `MessageUsage` rows, return the count) to `src/lib/message-usage-store.ts`, and `DELETE` in `src/app/api/admin/message-usage/route.ts` (401 without a session, 403 for a normal admin, 400 unless the body is `{"confirm": true}`, 200 `{"data":{"deleted":n}}`).
- [X] T020 [US2] In `src/components/admin-message-usage.tsx` add, for the developer role only, a "Reset usage" action in the Pricing card area with a two-step confirmation that states how many records will be deleted and that it cannot be undone (danger colour only for the final confirm, Cancel available, focus moves to the confirm text), then reloads the summary. Verify ([quickstart.md](quickstart.md) 12).

- [X] T021 [US1] Test traffic (FR-018): in `src/lib/notifications.ts` record a message as kind `test` when its reservation has `isTest` (booking made under the name "Test"): staff email, guest request email, Telegram alert, WhatsApp and the guest confirmed email. Verify: book as "Test" with `delivered@resend.dev`, confirm it: counts go to Tests, billable counts and total unchanged.

---

## Phase 5: User Story 3 - Look at previous periods (P2)

**Goal**: any admin picks an earlier billing period and sees its counts, prices and total; past message costs never change.

**Independent test**: [quickstart.md](quickstart.md) steps 8 and 9.

- [X] T013 [US3] In `src/components/admin-message-usage.tsx` add a period selector (labels from the API `periods` list, default the current period, newest first) and show a short "no data" note for periods before the first recorded message.
- [X] T014 [US3] Verify locally ([quickstart.md](quickstart.md) 8, 9): insert fake rows into the previous period and around the 21st/22nd boundary in the throwaway database (summer and winter offsets); each lands in the right period; changing prices afterwards leaves past message costs unchanged.

---

## Phase 5b: User Story 4 - Paid tracking (P2)

**Goal**: the developer marks finished periods paid and sets when billing began; every admin sees status and what is still owed.

**Independent test**: [quickstart.md](quickstart.md) steps 13 and 14.

- [X] T022 [US4] In `prisma/schema.prisma` add `MessageInvoice` (`id` cuid, `periodId` String `@unique`, `amountCents` Int, `paidAt` DateTime default now, `note` String?) and `MessagePricing.billingStart` String? and `MessagePricing.chargeMessages` Boolean default true; add a second hand-written migration `prisma/migrations/<timestamp>_message_invoices/migration.sql` (additive). Apply locally with explicit env, `prisma generate`, and confirm `prisma migrate diff` (explicit env) is empty.
- [X] T023 [US4] In `src/lib/message-usage-store.ts`: include `billingStart` and `chargeMessages` in get/save pricing (when `chargeMessages` is false the total excludes message costs and `charged` is false) (valid period start for the billing day, not in the future, or cleared); list periods from the earlier of the first recorded period and `billingStart`; compute each finished period's total in one pass over non-test rows; return per-period `status`, the selected period's `invoice` and `outstanding`; add `setInvoicePaid({ period, paid, note })` (finished periods only, snapshot of the total, note up to 200 characters; unpaid deletes the row).
- [X] T024 [P] [US4] Create `src/app/api/admin/message-usage/invoices/route.ts` (`PUT`, developer only, 401/403/400 per the contract) and pass `billingStart` through `src/app/api/admin/message-usage/pricing/route.ts`.
- [X] T025 [US4] In `src/components/admin-message-usage.tsx`: the owed notice at the top for every admin, status in the period list and invoice card ("Paid on <date>, €x, note" / "Unpaid" / "In progress"), developer-only "Mark as paid" (optional note) and "Mark as unpaid", a developer-only "Billing began with period" field and an "Add message costs to the total" switch in the Pricing card, and a "not charged" marking on channel lines when the switch is off. Update the Reset text (paid marks stay). Verify per [quickstart.md](quickstart.md) 13 and 14.

- [X] T026 [US2] Base fee breakdown (FR-023): add `MessagePricing.baseFeeItems` Json? in `prisma/schema.prisma` and a third additive migration `prisma/migrations/<timestamp>_base_fee_items/migration.sql` (apply locally with explicit env, `prisma generate`, empty `migrate diff`). In `src/lib/message-usage-store.ts` add default items, validation, get/save through the pricing view, and `baseFeeBreakdown` in the summary (monthly per line rounded to cents, covered = sum, remainder = max(0, base fee - covered)). Pass `baseFeeItems` through the pricing route.
- [X] T027 [US2] In `src/components/admin-message-usage.tsx` show "What the base fee covers" under the base fee line for every admin (a `details` block; lines, covered total, remainder line), and add a developer-only line editor in the Pricing card (name, amount, month or year, remove, add up to 8). Verify per [quickstart.md](quickstart.md) 15.

- [X] T028 [US2] Scheduled base fee change (FR-024): add `MessagePricing.nextBaseFeeCents` Int? and `nextBaseFeeFrom` String? in `prisma/schema.prisma` and a fourth additive migration `prisma/migrations/<timestamp>_next_base_fee/migration.sql` (apply locally with explicit env, `prisma generate`, empty `migrate diff`). In `src/lib/message-usage-store.ts` add `baseFeeForPeriod(pricing, periodId)` (next fee when `periodId >= nextBaseFeeFrom`) and use it in every total, the breakdown remainder and `outstanding`; validate in `savePricing` (both or neither; fee 0 to 10000.00 with up to 2 decimals; date a period start for the saved billing day and later than the current period unless unchanged); return `nextBaseFee`, `nextBaseFeeFrom`, `baseFee` and `upcomingFee` in the summary. Pass both fields through the pricing route.
- [X] T029 [US2] In `src/components/admin-message-usage.tsx` show the upcoming change in the invoice card for every admin, show each period's own base fee, and add developer-only "New base fee" and "Applies from period starting" fields (with a clear action) to the Pricing card. Verify per [quickstart.md](quickstart.md) 16.

- [X] T030 [US2] Setup balance (FR-025): add `MessagePricing.setupPriceCents` Int?, `setupMonthlyCents` Int?, `setupFrom` String? in `prisma/schema.prisma` and a fifth additive migration `prisma/migrations/<timestamp>_setup_balance/migration.sql` (apply locally with explicit env, `prisma generate`, empty `migrate diff`). Add `periodAfter(billingDay, startId, n)` to `src/lib/message-usage-period.ts`. In `src/lib/message-usage-store.ts`: validate in `savePricing` (all or none; price 1 to 10000000 cents; monthly 1 to 1000000 cents and not above the price; start a period start for the saved billing day); compute `setup` (finished periods counted from the start, paid = min(price, count x monthly), remaining, paid off by) in the summary. Pass the three fields through the pricing route and the pricing view (setup data is returned to every admin; editing is developer only).
- [X] T031 [US2] In `src/components/admin-message-usage.tsx` add developer-only fields (setup price, monthly part, counting from) to the Pricing card and a "Setup balance" card for every admin (price, paid, left, paid off by, a progress bar with text). Verify per [quickstart.md](quickstart.md) 17.

- [X] T032 [US2] Breakdown with setup (FR-023, FR-025): in `src/lib/message-usage-store.ts` change the default Resend line to 0.00 per month (free plan, up to 3,000 emails a month) and, in `getPeriodSummary`, add a derived "Platform setup" line to `baseFeeBreakdown.items` for each period from `setupFrom` until paid off (monthly part; the last period `min(monthly, price - index x monthly)`), included in `covered` before the remainder. Verify per [quickstart.md](quickstart.md) 17.

- [X] T033 [US2] Extra charges (FR-026): add `MessageExtraCharge` (`id` cuid, `periodId` String indexed, `label` String 1 to 60 characters, `amountCents` Int 1 to 10000000, `note` String? up to 140 characters, `createdAt` default now) to `prisma/schema.prisma` and a sixth additive migration `prisma/migrations/<timestamp>_extra_charges/migration.sql` (apply locally with explicit env, `prisma generate`, empty `migrate diff`). In `src/lib/message-usage-store.ts` add `addExtraCharge`/`removeExtraCharge` (validation per the data model; max 20 per period; refused when the period has an invoice row; period must be valid and started), include each period's extra charges in `periodTotalCents`, the selected period `total`, `outstanding` and the paid snapshot, and return `extraCharges` and `extraTotal` in the summary. Create `src/app/api/admin/message-usage/extra-charges/route.ts` (`POST`, `DELETE`, developer only) returning the summary for that period.
- [X] T034 [US2] In `src/components/admin-message-usage.tsx` show extra charge lines under the base fee for every admin and add a developer-only "Extra charges" form (name, amount, note) with a remove button per line for the selected period, disabled with a reason when the period is paid. Verify per [quickstart.md](quickstart.md) 18.

- [X] T035 [US2] Setup balance counts paid periods only (FR-025): in `src/lib/message-usage-store.ts` change `setupBalanceOf` to take the set of paid period ids, count paid periods from `setupFrom` (finished, an invoice row exists), cap at the price, and move `paidOffBy` one period later per finished, unpaid period from the start; update the text in `src/components/admin-message-usage.tsx` ("goes down when a period is marked paid"). Verify per [quickstart.md](quickstart.md) 17.

- [X] T036 [US2] Free email allowance (FR-027): add `MessagePricing.emailFreeAllowance` Int NOT NULL DEFAULT 3000 in `prisma/schema.prisma` and a seventh additive migration `prisma/migrations/<timestamp>_email_free_allowance/migration.sql` (apply locally with explicit env, `prisma generate`, empty `migrate diff`). In `src/lib/message-usage-store.ts` validate it in `savePricing` (whole number 0 to 1000000), return it in the pricing view, order the usage rows by `sentAt`, and compute each channel's cost for a period from the rows in send order, skipping the first `emailFreeAllowance` email recipients (also in `periodTotalCents`); add `free` and `freeAllowance` to the channel summary. Pass it through the pricing route.
- [X] T037 [US2] In `src/components/admin-message-usage.tsx` show "x of 3,000 free emails used" in the messages card for every admin, mark free emails on the invoice email line and in the table, and add a developer-only "Free emails per period" field to the Pricing card. Verify per [quickstart.md](quickstart.md) 19.

- [X] T038 [US2] Starting email count (FR-028): add `MessagePricing.emailStartCount` Int? and `emailStartPeriod` String? in `prisma/schema.prisma` and an eighth additive migration `prisma/migrations/<timestamp>_email_start_count/migration.sql` (apply locally with explicit env, `prisma generate`, empty `migrate diff`). In `src/lib/message-usage-store.ts` validate both (both or none; count a whole number 0 to 1000000; date a period start for the saved billing day), return them in the pricing view, use an effective allowance of `max(0, allowance - count)` for the start period in every email cost and total, and add `before` to the channel summary. Pass both through the pricing route.
- [X] T039 [US2] In `src/components/admin-message-usage.tsx` show used = `before` + `free` in the free emails note and add developer-only "Emails already sent before tracking" and "in the period starting" fields to the Pricing card. Verify per [quickstart.md](quickstart.md) 20.

- [X] T040 [US2] Base fee split bar (FR-029): add six categorical chart colours and a neutral "Other" as `--a-viz-1..6` / `--a-viz-other` in both theme blocks of `src/app/admin/admin.css` (palette validated with the dataviz validator on both admin surfaces); in `src/components/admin-message-usage.tsx` draw a thin segmented bar (8px, rounded ends, 2px surface gaps, `role="img"` with an aria-label listing every part, amount and share) above the "What the base fee covers" list and a swatch on each list row; fold parts beyond the sixth into "Other". Verify in both themes and on a phone-width screen.

- [X] T041 [US2] Monthly summary and print (FR-030): add `MessagePricing.documentIssuer` String? (up to 80 characters) and `documentFooter` String? (up to 200 characters) in `prisma/schema.prisma` and a ninth additive migration `prisma/migrations/<timestamp>_summary_document_text/migration.sql` (apply locally with explicit env, `prisma generate`, empty `migrate diff`). In `src/lib/message-usage-store.ts` read, validate (trim, empty to null, length limits) and return both in the pricing view (omitted in the save input = unchanged); pass them through the pricing route.
- [X] T042 [US2] In `src/components/admin-message-usage.tsx` rename the card to "Monthly summary", add a "Print or save as PDF" button (`window.print()`), a print-only header (issuer, title, period, printed date) and footer, and developer-only "Name on the printout" and "Footer note" fields in the Pricing card. In `src/app/admin/admin.css` add the print stylesheet: only the card prints, white page, dark ink, chart colours kept, controls hidden. Verify per [quickstart.md](quickstart.md) 21.

- [X] T043 [US2] Clearer Pricing card (no requirement change): in `src/components/admin-message-usage.tsx` make each Pricing section a collapsed `details` whose summary shows the current value in one line (for example "EUR 1,500.00, EUR 50.08 a month, from 22 Oct 2026"), and replace the four period date inputs with a select of valid period starts for the billing day (plus "Not set") so an invalid date cannot be chosen; style in `src/app/admin/admin.css`. Verify the form still saves and validates as before.

---

## Phase 6: Polish and cross-cutting

- [X] T015 [P] Audit the new UI with `web-design-guidelines` (ignore its Title Case rule; our copy is sentence case) and `vercel-react-best-practices` on `src/components/admin-message-usage.tsx` and the tab wiring; fix real findings.
- [X] T016 [P] Docs: add the Usage tab and the developer role to `docs/design.md` (admin section) and a line to `CLAUDE.md` only if it changes how to work; mention the two new env vars in `.env.example` (done in T001) and keep the constitution as is (Technology Constraints do not change).
- [X] T017 Run `npm run lint` and `npm run build`; fix failures. Walk through every scenario in [quickstart.md](quickstart.md) once more, confirm the booking form, guest emails, staff alerts and the notification center behave as before, then tick completed tasks in this file.
- [ ] T018 Production rollout, only with the owner's explicit approval at each step, in this order: (a) owner sets `DEV_ADMIN_USERNAME` and `DEV_ADMIN_PASSWORD` in Vercel; (b) apply the additive migration to production BEFORE the code is merged and deployed, because the new code selects `AdminUser.role` and would fail every login without it (old code ignores the new column and tables); verify the datasource and that exactly one migration is pending; (c) owner merges the PR so it deploys; (d) developer login works and shows the edit form, the normal admin login shows no controls; (e) developer sets the real prices and billing day; (f) the developer sets the billing start and marks earlier periods paid as agreed with the owner; (g) after all testing, the developer resets usage (T019/T020) so the owner starts clean, and one real booking later shows counts. Nothing is dropped or updated in existing tables.

---

## Dependencies and order

- T001 first. Phase 2 (T002-T005) blocks all stories; T003 is parallel with T002, T004 is independent of T002/T003 but T002 must precede T004's use of the role column, T005 needs T002 and T003.
- US1 (T006-T009) delivers the MVP. T007 can run in parallel with T006. T008 needs T007.
- US2 (T010-T012, T019-T020) needs US1's tab and the foundation; T010 is parallel with T011 once T005 exists, but T011 shares a file with T008 and T013, so do those in order.
- US3 (T013-T014) needs the tab from US1.
- Polish after all stories; T018 is separate from the merge and needs approval.

## Parallel examples

- After T002: T003 and T004 together (different files).
- In US1: T006 (notifications.ts) and T007 (new route) together.
- In US2: T010 (new route) while T011 edits the component.
- Polish: T015 and T016 together.

## Implementation strategy

MVP is Phase 1 + 2 + US1: counts visible to all admins with defaults. Then US2 (prices, total, developer role), then US3 (past periods). Ship all three in one PR, but each story can be checked on its own.
