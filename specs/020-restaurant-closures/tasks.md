# Tasks: Restaurant closures

**Input**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: included for pure logic in `src/lib` (constitution: tests ship with the change; no database, network or `.env`). Write them first.

**Story order**: US1, US2, US4, US5, US3. Telegram (US3) is last, as the plan's delivery order says.

**Local test warning**: `.env.local` holds real Telegram and email settings; use a test bot and `delivered@resend.dev`.

**Database warning**: every Prisma command must get a throwaway `DATABASE_URL` and `DIRECT_URL`; the default points at production.

## Phase 1: Setup

- [X] T001 Create branch `020-restaurant-closures` from `main` carrying `specs/020-restaurant-closures/`, leaving the uncommitted `specs/019-whatsapp-booking-assistant/` changes on their own branch (ask the owner before committing them)
- [X] T002 [P] Add `TELEGRAM_WEBHOOK_SECRET` and `TELEGRAM_ADMIN_USER_IDS` (comma-separated numeric ids) with comments to `.env.example`

## Phase 2: Foundational (blocks all stories)

- [X] T003 Add to `prisma/schema.prisma`: enum `ClosureReason` (`christmas`, `easter`, `summer`, `public_holiday`, `private_event`, `sudden`, `other`); model `RestaurantClosure` (`id` cuid, `startDate` and `endDate` String `YYYY-MM-DD`, `reason`, `noticeDays` Int default 14, `note` String?, `createdBy` String, `createdAt`, `updatedAt`, `@@index([endDate, startDate])`). Create the additive migration in `prisma/migrations/` on a throwaway database. Do not change `ReservationClosure`
- [X] T004 [P] Write `tests/unit/closure-rules.test.ts`: validation (`endDate >= startDate`, range at most 366 days, `noticeDays` 0 to 90, `note` max 500, `endDate` not before today), overlap, announced/active/past on Lisbon dates, next open day (skips closures and closed weekdays, crosses new year), grouping of same-reason closures whose notice periods overlap
- [X] T005 Implement the pure rules in `src/lib/closure-rules.ts` until T004 passes
- [X] T006 Implement `src/lib/closure-store.ts`: list all, list not yet ended, find by date, create, update, delete; create and update check overlap and write in one serializable transaction and return the conflicting closure; reads return `[]` when the database is unavailable, like `src/lib/working-hours-store.ts`
- [X] T007 Implement `src/lib/closure-service.ts`: create, edit, delete using the rules and store, then `revalidatePath("/[locale]", "layout")` and `revalidatePath("/llms.txt")`; cover it in `tests/unit/closure-service.test.ts` with the store mocked

**Checkpoint**: closures can be stored and validated.

## Phase 3: US1, staff plan a closure and the website follows (P1) 🎯 MVP

**Goal**: one entry announces the closure, blocks bookings and shows "closed".
**Independent Test**: quickstart checks 1 to 4 and 6.

- [X] T008 [P] [US1] Extend `tests/unit/reservation-availability.test.ts` (mock `@/lib/closure-store`): a closed day has no slots and is unavailable in the month view; time blocks still apply outside closures
- [X] T009 [P] [US1] Extend `tests/unit/working-hours-open-now.test.ts`: closed during a closure even inside opening hours
- [X] T010 [US1] Make `src/lib/reservation-availability.ts` return no slots and `false` for days inside a closure (T008)
- [X] T011 [US1] In `src/app/api/reservations/route.ts` answer a closed day with `400 {code: "closed"}` and a message in the guest's language from `messages/{en,pt}.json`
- [X] T012 [US1] Make `src/lib/working-hours-open-now.ts` accept the closures and Lisbon date (T009)
- [X] T013 [P] [US1] Add admin routes per `contracts/closures-api.md` in `src/app/api/admin/closures/route.ts` and `src/app/api/admin/closures/[id]/route.ts`: session check, validate, `409 {conflict}` on overlap; `createdBy` from `getSessionUsername(sessionId)` in `src/lib/admin-access-store.ts`, else "back office"
- [X] T014 [P] [US1] Add public `src/app/api/closures/route.ts` returning only `startDate`, `endDate`, `reason` of closures not yet ended
- [X] T015 [US1] Add a `Closures` namespace to `messages/en.json` and `messages/pt.json`: reason titles, date-range sentences, "back on <date>", closed-day reason, "book another date" (sentence case, no emoji)
- [X] T016 [US1] Create `src/components/closure-notice.tsx` (plain style, `frontend-design` skill, tokens in `src/app/globals.css`), server-rendered from grouped announced and active closures
- [X] T017 [US1] Show the notice in `src/app/[locale]/page.tsx` and `src/app/[locale]/reserve/page.tsx` (set `revalidate = 60`)
- [X] T018 [US1] Show closed status with the next open day in `src/components/home-open-status.tsx` and `src/app/[locale]/page.tsx`, refreshing from `/api/closures`
- [X] T019 [US1] In `src/components/reserve-flow.tsx` load `/api/closures`; disable closed days with the reason in `aria-label` and `title` (not "fully booked"), and show the closed modal for a `closed` error
- [X] T020 [P] [US1] List current and announced closures in `src/app/llms.txt/route.ts`
- [X] T021 [P] [US1] Add `specialOpeningHoursSpecification` for announced and active closures in `src/lib/working-hours-schema.ts`, pass it from `src/app/[locale]/page.tsx`, and test in `tests/unit/working-hours-schema.test.ts`
- [X] T022 [US1] Create `src/components/admin-closure-dialog.tsx` using `AdminDialog`: first day, last day, reason, notice days (default 14), internal note; edit and delete with confirmation; list active bookings (`new` or `confirmed`, not archived, today or later) in the range with name, phone and time, before saving and after
- [X] T023 [US1] Create `src/components/admin-closures.tsx` (current and upcoming list, past list, add, edit) and place it in the Opening hours tab of `src/components/admin-back-office.tsx`, which loads closures and passes reservations
- [X] T024 [US1] In `src/components/admin-calendar.tsx` and `src/components/admin-back-office.tsx`: mark closure days with a shape and label different from time-window blocks, show the reason on the selected day, "Start a closure" (day prefilled as first and last) or "Edit closure", styles in `src/app/admin/admin.css`

**Checkpoint**: planned holidays work end to end. This can be released.

## Phase 4: US2, close suddenly from the back office (P1)

**Goal**: close and reopen today in one action.
**Independent Test**: quickstart check 5.

- [X] T025 [US2] Add tests to `tests/unit/closure-service.test.ts`: close today creates a one-day `sudden` closure; already closed is refused; reopen deletes it if it started today, sets `endDate` to yesterday if earlier, and refuses other reasons
- [X] T026 [US2] Implement close today and reopen in `src/lib/closure-service.ts`
- [X] T027 [US2] Add `POST` and `DELETE` in `src/app/api/admin/closures/today/route.ts` (`409` cases per contract)
- [X] T028 [US2] Add "Close today" and "Reopen" with a confirmation showing the number of bookings, then their names and phones, to `src/components/admin-today.tsx` and `src/components/admin-back-office.tsx`

**Checkpoint**: sudden closures work without Telegram.

## Phase 5: US4, festive Christmas style (P2)

**Goal**: Christmas closures look like the door poster.
**Independent Test**: quickstart check 7.

- [X] T029 [US4] Add the festive variant to `src/components/closure-notice.tsx` and `src/app/globals.css`: `public/mascot_logo.webp` as a circle, inline SVG tree, one date block per range; no new images or emoji; AA contrast, reduced motion, phone width
- [X] T030 [US4] Add the new color pairs to `scripts/check-contrast.mjs` and describe the notice in `docs/design.md`

## Phase 6: US5, reuse a past closure (P3)

**Goal**: copy, adjust, save.
**Independent Test**: quickstart check 9.

- [X] T031 [US5] Add a pure "copy one year ahead" function (29 February becomes 28) to `src/lib/closure-rules.ts` with tests in `tests/unit/closure-rules.test.ts`
- [X] T032 [US5] Add "Copy" in `src/components/admin-closures.tsx`, opening `src/components/admin-closure-dialog.tsx` prefilled and unsaved

## Phase 7: US3, close a day from Telegram (P2)

**Goal**: `/close` and `/open` with day buttons and Confirm.
**Independent Test**: quickstart check 8, with a separate test bot.

- [X] T033 [US3] Add `TelegramPendingAction` to `prisma/schema.prisma` (`id` cuid, `action` `close`|`open`, `date`, `telegramUserId`, `expiresAt` = created + 5 minutes, `usedAt` DateTime?) with a migration
- [X] T034 [P] [US3] Write `tests/unit/telegram-commands.test.ts` from `contracts/telegram-webhook.md`: secret and allowlist checks, `@BotName` suffix, 14 days without closed ones, reopenable days, callback data `p:c:`, `p:o:`, `c:`, `x:`, stale date, no guest data in replies
- [X] T035 [US3] Implement `src/lib/telegram-commands.ts` (pure) until T034 passes
- [X] T036 [P] [US3] Implement `src/lib/telegram-pending-store.ts`: create (and delete rows older than a day); claim with one conditional update (same user, unused, not expired)
- [X] T037 [P] [US3] Implement `src/lib/telegram-bot.ts`: send, edit message, answer callback, with timeout; never log the token or request URL
- [X] T038 [US3] Add close-a-day and reopen-a-day to `src/lib/closure-service.ts` (today `sudden`, later `other`, `noticeDays` 14, `createdBy` `telegram:<name> (<id>)`; reopen per research R7), with tests in `tests/unit/closure-service.test.ts`
- [X] T039 [US3] Implement `src/app/api/telegram/webhook/route.ts`: check order and status codes per contract, constant-time secret comparison, report failures to health
- [X] T040 [US3] Create `scripts/telegram-webhook.mjs <https url>`: `setWebhook` with `secret_token` and `allowed_updates` `["message","callback_query"]`; `setMyCommands` scoped to `TELEGRAM_CHAT_ID` (`close` "Close a day", `open` "Reopen a day")

## Phase 8: Polish

- [X] T041 Send the staff message "Closure added/removed: <dates> (<reason>). By <who>." from `src/lib/closure-service.ts` via `src/lib/notifications.ts` (only if the Telegram channel is on, usage kind `staff_alert`, never blocks the change), covering back office and bot (FR-020)
- [ ] T042 [P] Audit new UI with the `web-design-guidelines` and `vercel-react-best-practices` skills
- [ ] T043 Run all `quickstart.md` checks on a production build, including page refresh after changes (research R3)
- [X] T044 Run `npm run lint`, `npm test`, `npm run build`, `node scripts/check-contrast.mjs`
- [ ] T045 With the owner's approval: apply the new `prisma/migrations/` to production before the code is released (the build does not apply them), then set the production variables and run `scripts/telegram-webhook.mjs` for the live bot

## Dependencies

- Phase 1, then Phase 2, then US1.
- US2, US4 and US5 each need only US1. US3 needs US1 and the reopen logic of US2 (T026).
- T041 needs T007; verify bot messages after T039.

## Parallel opportunities

- Phase 2: T004 alongside T003.
- US1: T008 and T009; T013, T014, T020 and T021 once T006 and T007 are done.
- US3: T034, T036 and T037.

## Implementation strategy

MVP is Phases 1 to 3. Stop, validate and release, then add US2, the festive style, copy and Telegram one at a time.
