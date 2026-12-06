---

description: "Task list for Telegram alerts for staff"
---

# Tasks: Telegram alerts for staff

**Input**: Design documents from `/specs/003-telegram-staff-alerts/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: No automated suite exists (constitution) and none was requested. Validation is the manual scenarios in [quickstart.md](quickstart.md) plus `npm run lint` and `npm run build`.

**Format**: `- [ ] [ID] [P?] [Story] Description with file path`. `[P]` = different file, no dependency on an unfinished task.

## Phase 1: Setup

- [X] T001 [P] Document `TELEGRAM_BOT_TOKEN` (bot token from @BotFather) and `TELEGRAM_CHAT_ID` (staff group id, negative number) in `.env.example` with a "Telegram (staff alerts)" heading and placeholder values only
- [ ] T002 Create a Telegram bot and staff group, then put real `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `.env.local` (owner action; never commit, never paste in chat). Steps: [quickstart.md](quickstart.md) prerequisites

## Phase 2: Foundational (blocks both user stories)

- [X] T003 Add `"telegram"` to the `NotificationStatus.channel` union in `src/lib/notifications.ts` (currently `"email" | "whatsapp"`)
- [X] T004 [P] Add `createReservationV2ConfirmUrl(reservationId)` in `src/lib/reservation-confirmation.ts`: same token (`createReservationConfirmToken`), same 24 h TTL, URL path `/api/reservations-v2/confirm?token=...` built with the existing `resolveAppBaseUrl()`
- [X] T005 [P] Create `src/app/api/reservations-v2/confirm/route.ts` per [contracts/reservations-v2-confirm.md](contracts/reservations-v2-confirm.md): GET, verify token with `verifyReservationConfirmToken`; invalid → redirect `/en/reserve?confirm=invalid`; valid → `updateReservationV2Status(id, "confirmed")` from `src/lib/reservation-v2-store.ts`, redirect `/{locale}/reserve?confirm=success`; any error → `/en/reserve?confirm=error`. Mirror `src/app/api/reservations/confirm/route.ts`; keep the route thin

**Checkpoint**: v2 confirm link works on its own (open a generated link, status becomes `confirmed`).

## Phase 3: User Story 1 - Staff get an instant alert for every new reservation (Priority: P1) 🎯 MVP

**Goal**: A new reservation in either flow posts one message with details and a Confirm button to the staff group.

**Independent Test**: With real credentials in `.env.local`, submit a booking in each flow; one message per booking arrives with correct details ([quickstart.md](quickstart.md) scenarios 1 and 2).

- [X] T006 [US1] In `src/lib/notifications.ts` add a message builder for the staff text per [data-model.md](data-model.md): English, plain text, lines `New reservation request` / `Name` / `Date` + `Time` / `Guests` / `Phone` / `Notes`; empty values render as `-`; "Notes: truncated to 500 characters"; whole text kept under 4096 characters. v1 name = first + last name and notes = occasion + notes; v2 name = full name and notes = other info
- [X] T007 [US1] In `src/lib/notifications.ts` add a shared helper that POSTs to `https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage` per [contracts/telegram-send-message.md](contracts/telegram-send-message.md): JSON body with `chat_id`, `text`, `disable_web_page_preview: true`, no `parse_mode`, and `reply_markup.inline_keyboard = [[{ text: "Confirm", url }]]`; omit `reply_markup` when the confirm URL does not start with `https://`
- [X] T008 [US1] In `src/lib/notifications.ts` add and export `sendReservationTelegram(reservation: ReservationRecord)` (uses `createReservationConfirmUrl`) and `sendReservationV2Telegram(reservation: ReservationV2Record)` (uses `createReservationV2ConfirmUrl`), each returning `NotificationStatus` with `channel: "telegram"`
- [X] T009 [US1] Wire v1: in `src/app/api/reservations/route.ts` add `sendReservationTelegram(reservation)` to the existing `Promise.all` that runs after `createReservation`, and include its status in the `notifications` array of the 201 response
- [X] T010 [US1] Wire v2: in `src/app/api/reservations-v2/route.ts` add `sendReservationV2Telegram(reservation)` to the existing `Promise.all` after `createReservationV2`, and include its status in `notifications`
- [X] T010a [US1] Wire the new-shape branch of `src/app/api/reservations/route.ts` (the site's reservation form posts `fullName` there and uses the v2 store): add `sendReservationRequestTelegram` (alias of `sendReservationV2Telegram`, exported from `src/lib/notifications.ts`) to its `Promise.all` and to `notifications`. Found in manual testing; T009/T010 alone missed the branch the site actually uses
- [ ] T011 [US1] (alert text verified locally in the group; Confirm button still to verify on HTTPS) Run [quickstart.md](quickstart.md) scenarios 1 and 2 (alert content in both flows; Confirm button on an HTTPS URL for both v1 and v2 bookings)

**Checkpoint**: Staff alerts work end to end. This is the MVP.

## Phase 4: User Story 2 - A broken or missing alert channel never affects bookings (Priority: P1)

**Goal**: Unconfigured, rejected, slow or unreachable Telegram never fails, delays noticeably, or rolls back a booking, and always leaves a log warning.

**Independent Test**: Run [quickstart.md](quickstart.md) scenarios 3, 4 and 5: unset variables, wrong token, hostile text; each returns 201 with the booking saved.

- [X] T012 [US2] In the helper from T007 (`src/lib/notifications.ts`), when `TELEGRAM_BOT_TOKEN` or `TELEGRAM_CHAT_ID` is empty return `{ channel: "telegram", sent: false, reason }` and `console.warn("[telegram] skipped: missing TELEGRAM_BOT_TOKEN/TELEGRAM_CHAT_ID")` without calling Telegram
- [X] T013 [US2] In the same helper wrap the whole send in try/catch and add `signal: AbortSignal.timeout(5000)`; on non-2xx, `ok:false`, network error or timeout return `sent:false` with a short reason and `console.warn("[telegram] failed: <status> <description>")`. The function MUST never throw. Never log the request URL (contains the bot token), the confirm URL/token, or raw error objects
- [X] T014 [US2] When the confirm URL is not HTTPS (button omitted in T007), `console.warn` once per send saying the Confirm button was omitted because the base URL is not HTTPS; the alert is still sent
- [ ] T015 [US2] Run [quickstart.md](quickstart.md) scenarios 3, 4 and 5 and confirm the server log lines and that no secret appears in them

**Checkpoint**: Booking is unaffected by any Telegram state; owner can see why alerts stopped.

## Phase 5: Polish & Cross-Cutting

- [ ] T016 Run [quickstart.md](quickstart.md) scenario 6 (regression): email and WhatsApp unchanged with Telegram on and off; `notifications` array in the 201 response includes a `telegram` entry
- [X] T017 Run `npm run lint` and `npm run build`; fix any issues in the files touched by T001-T014
- [ ] T018 Amend `.specify/memory/constitution.md` Technology Constraints ("Notifications: Nodemailer (SMTP/Resend), Twilio WhatsApp and Telegram Bot API") with a patch version bump to 1.3.1 via `/speckit-constitution`
- [ ] T019 Add the Telegram variables to the production environment (Vercel) and redeploy; verify one real alert and one Confirm tap on the live HTTPS site (owner action)

## Dependencies & Execution Order

- Setup (T001-T002) → Foundational (T003-T005) → US1 (T006-T011) → US2 (T012-T015) → Polish (T016-T019).
- T001, T004, T005 are parallel (different files). T003 and T006-T008, T012-T014 all edit `src/lib/notifications.ts`, so they run in order.
- T009 and T010 depend on T008 and touch different files, so they can run together.
- US2 hardens the helper written in US1, so it follows US1 even though both are P1. US1 alone is a usable MVP only for the happy path; do not deploy US1 without US2.
- T018 can happen any time before merge. T019 is last.

## Parallel Example

```text
After T003:  T004 (reservation-confirmation.ts)  ||  T005 (reservations-v2/confirm/route.ts)
After T008:  T009 (reservations/route.ts)        ||  T010 (reservations-v2/route.ts)
```

## Implementation Strategy

1. Do Setup and Foundational, then US1 and check a real alert arrives (MVP).
2. Add US2 hardening before anything is deployed.
3. Polish, amend the constitution, then deploy and test once on production.

## Out of Scope (tracked separately)

- Existing bug: `sendReservationEmails` / `sendReservationV2Emails` throw on SMTP transport errors and can turn a saved booking into a 500 (see plan.md, "Known pre-existing issue"). Fix as its own change.
- In-chat confirm (callback button/webhook), guest-facing Telegram, alerts for status changes.
