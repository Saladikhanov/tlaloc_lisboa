---

description: "Task list for Admin notification center"
---

# Tasks: Admin notification center

**Input**: Design documents from `/specs/007-admin-notification-center/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/notification-settings-api.md](contracts/notification-settings-api.md), [quickstart.md](quickstart.md). Features 003-006 are merged into `main`; this branch is based on it.

**Tests**: No automated suite exists (constitution) and none was requested. Validation is the manual scenarios in [quickstart.md](quickstart.md), `npm run lint` and `npm run build`.

**Design and audit**: The page is UI work: use the `frontend-design` skill and the admin design system (`--a-*` tokens, light and dark themes, status shown with text as well as colour; see `docs/design.md`). After building, audit with `web-design-guidelines` and `vercel-react-best-practices` (CLAUDE.md); ignore the Title Case rule (admin copy is sentence case English).

**Safety**: Prisma commands MUST get `DATABASE_URL` and `DIRECT_URL` from `.env.local` explicitly and the datasource line in the output MUST read `127.0.0.1:54329 / tlaloc_dev` before anything is applied (a plain `migrate deploy` hits the production database). `.env.local` holds real Telegram and Resend settings: use `delivered@resend.dev` as the guest email in tests, and expect Telegram messages in the staff group.

**Format**: `- [ ] [ID] [P?] [Story] Description with file path`. `[P]` = different file, no dependency on an unfinished task.

## Phase 1: Setup

- [X] T001 Confirm the working tree is on `007-admin-notification-center`, `tlaloc-dev-pg` is running (`docker start tlaloc-dev-pg` if not), and `npm run dev` starts; no code change

## Phase 2: Foundational (blocks all user stories)

- [X] T002 In `prisma/schema.prisma` add model `NotificationPreference` per [data-model.md](data-model.md) (`id` cuid, `event` String, `channel` String, `enabled` Boolean, `options` Json?, timestamps, `@@unique([event, channel])`); create `prisma/migrations/<timestamp>_add_notification_preferences/migration.sql` (new table and unique index only); apply it to the throwaway database only, following the Safety note, then regenerate the client
- [X] T003 Create `src/lib/notification-settings-store.ts`: constants for event `new_reservation` and channels `telegram | email | in_app`; defaults from [data-model.md](data-model.md) (telegram and email enabled, in-app enabled with banner true, sound false, desktop false, no saved recipients); `getNotificationSettings(event)` merging saved rows over defaults and falling back to defaults if the database read fails; `saveNotificationSetting({ event, channel, enabled?, options? })` as an upsert with validation (unknown event or channel rejected; `options` for in_app limited to the three booleans; for email `{ to }` with at most 5 distinct addresses, each trimmed, lower-cased and checked with `isValidEmail` from `src/lib/email-validation.ts`, an empty list clears; `options` refused for telegram) throwing an error whose message names the offending address; helpers `isStaffChannelEnabled(channel, event)` and `getEffectiveStaffRecipients()` (saved list, else `RESERVATION_NOTIFY_EMAIL`, else empty). Depends on T002
- [X] T004 [P] Create `src/lib/notification-status.ts`: `getChannelStatuses()` returning per channel `configured` and plain-language `missing` labels (Telegram: "Telegram bot", "Telegram chat"; email: "Email sender settings", and "Staff email address" only when no saved recipient and no server default), `usingDefault` and `defaultMasked` (e.g. `b***@tlaloc-restaurant.pt`) for email; never returns tokens, passwords or the unmasked default. Reads environment variables only
- [X] T005 Create `src/app/api/admin/notification-settings/route.ts`: `GET` and `PATCH` per [contracts/notification-settings-api.md](contracts/notification-settings-api.md); `isAdminRequestAuthenticated()` first (401), `400` with the validation message on bad input, `500 { error: "Could not save settings." }` on failure; both return the full state shape (settings merged with statuses); `Cache-Control: no-store`; keep the route thin. Depends on T003, T004

**Checkpoint**: Settings can be read and saved through the API with an admin session.

## Phase 3: User Story 1 - Turn staff alert channels on or off (Priority: P1) 🎯 MVP

**Goal**: Staff switch channels on or off from the admin, centrally, with immediate effect on the next booking and no effect on bookings or guest emails.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 1, 2, 3, 5, 11 and 12.

- [X] T006 [US1] In `src/lib/notifications.ts` gate the staff alerts: read `getNotificationSettings` once per booking in the v2 (and legacy v1) email and Telegram send functions; when Telegram is off return `{ channel: "telegram", sent: false, reason: "Disabled in settings." }` without calling the API; split the combined email send so the staff message and the guest message are decided separately: the staff message is sent only when email is enabled and `getEffectiveStaffRecipients()` is non-empty (to all recipients), the guest message depends only on the guest address and the sender settings; change `readSmtpConfig` so a missing staff address no longer blocks guest emails (and `sendGuestConfirmedEmail` keeps working); a failed settings read means "enabled". Depends on T003
- [X] T007 [P] [US1] Create `src/components/admin-notification-center.tsx` (client component): loads `GET /api/admin/notification-settings`, one card per channel (Telegram, Email, In-app) with a labelled on/off switch, the channel's state in words, saving with `PATCH` on change, reverting the switch and showing a short message if the save fails, a warning when every channel is off, and a warning on a channel that is on but not configured. Use only `--a-*` tokens, keyboard-focusable controls, status never by colour alone; apply `frontend-design`. Depends on T005
- [X] T008 [US1] Add the tab: in `src/components/admin-shell.tsx` add a `notifications` item (label "Notifications") to `TABS` (it lands in the More group); in `src/components/admin-back-office.tsx` extend `TabId` and `adminTabIds` with `"notifications"` and render `<AdminNotificationCenter />` when active. Depends on T007
- [X] T009 [P] [US1] Add the page styles to `src/app/admin/admin.css` (channel cards, switch rows, status text, warnings) with `--a-*` tokens only, working in light and dark and at 375px. Depends on T007

**Checkpoint**: Quickstart 1, 2, 3, 5, 11, 12 pass.

## Phase 4: User Story 2 - See whether a channel works and test it (Priority: P1)

**Goal**: Each channel shows whether it is ready and can be tested.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 6 and 8.

- [X] T010 [US2] Create `src/app/api/admin/notification-settings/test/route.ts` (admin session, `400` for any channel other than `telegram` or `email`) and the sending helpers in `src/lib/notification-status.ts`: Telegram test = a plain message clearly marked "TEST" with no button, sent with the existing Telegram sender (export a small plain-text variant from `src/lib/notifications.ts` if needed); email test = a short clearly marked test message sent through the existing SMTP config to the effective recipients; return `{ sent, to?, reason? }` with a short reason and no secrets (server default shown masked); 5 s Telegram and the existing SMTP timeouts apply; a test never creates or touches a reservation. Depends on T004, T006
- [X] T011 [US2] In `src/components/admin-notification-center.tsx` show per channel the ready or not-ready state with the missing items in plain words, a "Send test" button with a pending state and the result ("Sent to ..." / "Failed: <reason>") announced with `aria-live`; for in-app the test runs in the browser by calling an `onTestInApp` prop that the back office wires to the existing toast, sound and desktop functions (pass it from `src/components/admin-back-office.tsx`). Depends on T007, T010

**Checkpoint**: Quickstart 6, 8 pass.

## Phase 5: User Story 3 - Choose who receives the notification emails (Priority: P1)

**Goal**: Staff set the staff alert recipients from the back office, with the server default as fallback.

**Independent Test**: [quickstart.md](quickstart.md) scenario 7.

- [X] T012 [US3] In `src/components/admin-notification-center.tsx` add the recipients editor to the email card: shows the saved addresses (or "Using the server default" with the masked address), add and remove addresses (up to 5), save via `PATCH` with `{ channel: "email", options: { to } }`, show the server's validation message next to the field (invalid, duplicate, more than 5), a note saying where alerts will go, and `aria-describedby` wiring for errors. Depends on T005, T007
- [X] T013 [US3] Verify the recipient rules against the dev database and fix gaps in `src/lib/notification-settings-store.ts` or `src/lib/notifications.ts`: saved addresses receive the alert and the default does not; clearing returns to the default; no saved address and no default makes email not ready while the guest email still goes out; the test email names where it was sent. Depends on T006, T010, T012

**Checkpoint**: Quickstart 7 passes.

## Phase 6: User Story 4 - Choose what the in-app alert does (Priority: P2)

**Goal**: Banner, sound and desktop notification are shared settings; browser permission stays per device.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 4 and 5.

- [X] T014 [US4] In `src/components/admin-back-office.tsx` make `announceNewReservation` fetch the current in-app settings at alert time (`GET /api/admin/notification-settings`, `cache: "no-store"`, fall back to the last known options and then to the defaults if the request fails) and apply `enabled`, `banner`, `sound` and `desktop`; the reservation list and polling path stay unchanged; remove the per-browser sound and desktop toggles and their `localStorage` handling from the Settings tab but keep the banner colour choice there, with a short pointer to the Notifications tab. Depends on T005
- [X] T015 [US4] In `src/components/admin-notification-center.tsx` add the in-app card options: switches for banner, sound and desktop notification saved with `PATCH`, plus the per-device browser permission state ("Allowed", "Blocked", "Not asked", "Not supported") and an "Allow on this device" action that requests permission (reuse the existing permission logic in the back office via props). Depends on T007, T014

**Checkpoint**: Quickstart 4, 5 pass.

## Phase 7: Polish and cross-cutting

- [X] T016 Verify the server-side behaviours end to end against the dev database and fix gaps: default behaviour with no rows; Telegram off, email off and all off (booking saved, guest emails still sent, `notifications[]` shows "Disabled in settings."); a failing settings read still alerts on every channel; the three endpoints return 401 without a session; the staff Confirm link in the email and the Telegram alert still works. Depends on T006, T010
- [X] T017 [P] Add a short "Notification center (feature 007)" section to `docs/design.md`; update `.env.example` comments for `RESERVATION_NOTIFY_EMAIL` to say it is the default recipient that the back office can override
- [X] T018 Audit `src/components/admin-notification-center.tsx` and the changed parts of `admin-back-office.tsx` with `web-design-guidelines` and `vercel-react-best-practices`; check both admin themes and 375px; fix real findings
- [X] T019 Run `npm run lint` and `npm run build`; fix failures. Then walk through every scenario in [quickstart.md](quickstart.md) and tick the acceptance scenarios in [spec.md](spec.md). Depends on all above
- [ ] T020 Owner-side check after deploy: the migration must be applied to production first (the owner decides when); then toggle each channel, set a recipient, send tests, and book once. Not blocking the merge

## Dependencies and order

- T001 -> T002 -> T003 -> (T004 parallel) -> T005 -> user stories -> Polish.
- T006 (server gating) and T007-T009 (page) can proceed in parallel after T005. US2 needs T006 for the email split, US3 needs T007 and T010, US4 needs T005 and T007.
- `admin-notification-center.tsx` is edited by T007, T011, T012 and T015: do those in order.
- MVP: Phase 2 + US1. US2 and US3 are both P1 and should ship together with it; US4 is the follow-up.

## Implementation strategy

1. Land the table, store, status helper and API (Phase 2).
2. Server gating and the page with switches (US1), test locally.
3. Status and test (US2), then recipients (US3).
4. In-app options and removal of the per-browser toggles (US4).
5. Verify, audit, polish, open the PR.
