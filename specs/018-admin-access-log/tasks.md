---

description: "Tasks for admin access log, usage insights and health alerts"
---

# Tasks: Admin access log, usage insights and health alerts

**Input**: `/specs/018-admin-access-log/` (plan.md, spec.md, research.md, data-model.md, contracts/api.md, quickstart.md)

**Tests**: Constitution requires Vitest tests for non-trivial pure logic in `src/lib`, so unit tests are included for the pure modules only (no database, network or `.env`). UI and flows are checked with quickstart.md.

**Rules for every task**: use the throwaway database (always pass `DATABASE_URL` and `DIRECT_URL` to Prisma; the default hits production). Logging code must never throw into a request. Admin text is English only. Use `--a-*` tokens (light and dark) and the `frontend-design` skill for UI; audit UI afterwards with `web-design-guidelines` and `vercel-react-best-practices` (sentence case copy).

## Format: `[ID] [P?] [Story] Description`

## Phase 1: Setup

- [x] T001 Add models `AdminSession`, `AdminAccessEvent`, `AdminAreaVisit`, `HealthProblem` to `prisma/schema.prisma` exactly as in `specs/018-admin-access-log/data-model.md` (fields, types, nullable markers and indexes; `username` max 100, `userAgent` max 200, health `message` max 200; no relations to `AdminUser`).
- [x] T002 Create the additive migration with `npm run prisma:migrate` (name `admin_access_log`) against the throwaway database only; check the SQL creates only the four new tables and indexes.
- [x] T003 [P] Document `MASTER_TELEGRAM_BOT_TOKEN` and `MASTER_TELEGRAM_CHAT_ID` (optional, both needed) in `.env.example`.

## Phase 2: Foundational (blocks all stories)

- [x] T004 [P] Create `src/lib/request-context.ts` (pure): `getGeo(headers)` reading `x-vercel-ip-country`, `x-vercel-ip-country-region`, `x-vercel-ip-city` (city URL-decoded, bad encoding tolerated, missing gives null), and `parseUserAgent(ua)` returning `{ browser, os, device }` with device one of `desktop|mobile|tablet|unknown`, plus `truncateUserAgent` (max 200). No new dependency.
- [x] T005 [P] Write `tests/unit/request-context.test.ts`: Vercel headers present/absent/encoded city (`S%C3%A3o%20Paulo`), Chrome/Safari/Firefox/Edge on Windows/macOS/Linux/iOS/Android, tablet, empty and garbage UA.
- [x] T006 Update `src/lib/admin-auth.ts`: token becomes `<expiry>.<role>.<sid>.<signature>` (signature over `role:expiry:sid`) for new sign-ins; keep validating the old 2-part and 3-part tokens (they have no session id). Add `getAdminSessionInfo(token)` returning `{ role, sessionId | null }`; `createAdminSessionToken(role, sessionId)`. Existing behaviour and cookie options unchanged.
- [x] T007 Write `tests/unit/admin-auth-session.test.ts`: new token round-trips role and sid; tampered sid or role fails; expired fails; old 2-part admin and 3-part developer tokens still valid with null sid.
- [x] T008 Add `getAdminRequestSession()` to `src/lib/admin-request.ts` returning `{ role, sessionId }` or null.
- [x] T009 Create `src/lib/master-alert.ts`: `sendMasterAlert(text)` posting to the Telegram Bot API with `fetch` using `MASTER_TELEGRAM_BOT_TOKEN`/`MASTER_TELEGRAM_CHAT_ID`; returns `"skipped"` if either is unset; 3 second timeout; never throws; never logs the token. Plain text only (no `parse_mode`) because usernames are attacker-typed. Text must not contain passwords or session tokens.
- [x] T010 [P] Write `tests/unit/master-alert.test.ts` (mock `fetch`): skipped when unconfigured, sends once when configured, swallows network error and timeout.
- [x] T011 Create `src/lib/admin-access-store.ts` with the shared write helpers only: `startSession`, `recordEvent` (success/failed/signout), `endSession`, `touchSession`, `recordVisit` (ignore a repeat of the same area for the same session within 60 seconds), `pruneOldRows` (delete rows older than 12 months in all four tables). Every function catches errors, logs with `console.error`, and returns without throwing. Callers run non-essential writes inside Next's `after()` so they never delay the response and are not killed when it ends.
- [x] T012 Add the developer guard for access-log routes: helper in `src/lib/admin-request.ts` or reuse `isDeveloperRequest()`; routes return 401 when signed out and 403 for the regular admin role.

**Checkpoint**: foundation ready.

## Phase 3: User Story 1 - Sign-in log (P1) MVP

**Goal**: master admin sees every sign-in attempt with who, when, IP, location, device, and filters them.

**Independent test**: quickstart steps 3 and 4 (Sign-ins list) and 5 (403 for regular admin).

- [x] T013 [US1] Update `src/app/api/admin/login/route.ts`: on success create a session (`startSession`) and put its id in the cookie (T006); record a `success` event with geo/device and `newLocation` (true when no earlier success for this username has that country; false when country unknown); on failure record a `failed` event (username as typed, truncated to 100; never the password; `role` set only if the username belongs to a developer account); call `pruneOldRows` at most once per login; when `isLoginBlocked` refuses an attempt record a `blocked` event, at most 5 per address per hour (FR-035). Run event writes inside `after()`. Response bodies and status codes unchanged; all logging after validation and swallowed on error.
- [x] T014 [US1] Update `src/app/api/admin/logout/route.ts`: read the session id from the cookie, call `endSession` (`endReason` = `signed_out`) and record a `signout` event; logout still succeeds without a session id or on error.
- [x] T015 [US1] Add `listEvents(filters)` to `src/lib/admin-access-store.ts`: filters `username`, `outcome`, `from`, `to` (dates as Europe/Lisbon days), `includeMaster` (default excludes role `developer`), cursor paging newest first, limit default 50 max 200; every query only returns rows newer than 12 months (FR-013).
- [x] T016 [US1] Create `src/app/api/admin/access-log/events/route.ts` per contracts (GET, developer only, `no-store`, `format=csv` returns up to 10,000 filtered rows as `text/csv` with escaped fields; cells starting with `=`, `+`, `-`, `@` or a tab are prefixed with `'`; put this `csvCell()` helper in `src/lib/admin-access-summary.ts` and test it in T021).
- [x] T017 [US1] Add the "Access log" tab: add `"access"` to `TabId`, `adminTabIds` in `src/components/admin-back-office.tsx` and to `TABS`/`TAB_IDS` in `src/components/admin-shell.tsx`, shown only when `/api/admin/session` returns role `developer`; a regular admin opening `?tab=access` gets the reservations tab.
- [x] T018 [US1] Create `src/components/admin-access-log.tsx` with a sub-navigation (Overview, Sign-ins, Sessions, Health; only Sign-ins live now, others added by later stories) and the Sign-ins view: newest-first table (stacked cards on phones), outcome shown by text plus icon (not colour alone), "New location" marker, "Unknown" location, filters (username, outcome, date range), "Include master admin" toggle, load-more, CSV export button, empty and error states. Use the `frontend-design` skill.
- [x] T019 [US1] Manual check with quickstart steps 3, 4, 5 and the "new location" case using `x-vercel-ip-*` headers via curl.

## Phase 4: User Story 2 - Usage overview (P2)

**Goal**: visits per area and people, sign-ins over time.

**Independent test**: quickstart step 4 Overview (Reservations 2, Menu 1, others 0).

- [x] T020 [P] [US2] Create `src/lib/admin-access-summary.ts` (pure): `summarizeUsage({ visits, sessions, events, areas, period })` returning per-area `{ visits, people }` sorted most used first and including every known area with zero, sign-ins per day (success/failed), active people, sessions per person with last seen, average session minutes; `resolvePeriod(period, from, to, now)` for `today|7d|30d|custom` in Europe/Lisbon.
- [x] T021 [P] [US2] Write `tests/unit/admin-access-summary.test.ts`: `csvCell` neutralises `=cmd`, `+1`, `-1`, `@x`, tab-leading and quotes/commas/newlines; zero-visit areas listed, sorting, distinct people counted once, period boundaries across midnight Lisbon, empty data.
- [x] T022 [US2] Create `src/app/api/admin/activity/route.ts` (POST, any signed-in admin): `visit` requires `area` from the tab allowlist (else 400) and records a visit and touches the session; `ping` touches the session; a token without a session id returns 204 and records nothing; always 204 on logging errors.
- [x] T023 [US2] In `src/components/admin-back-office.tsx` send the beacon: `visit` on first load and each tab change; `ping` at most every 2 minutes, only after real pointer or key input while the page is visible. Never from the existing data-refresh timers. Fire-and-forget with `keepalive`, failures ignored.
- [x] T024 [US2] Add `getUsageData(period, includeMaster)` to `src/lib/admin-access-store.ts` and `src/app/api/admin/access-log/overview/route.ts` per contracts (developer only).
- [x] T025 [US2] Add the Overview view to `src/components/admin-access-log.tsx`: period picker (today, 7 days, 30 days, custom), per-area bars with counts and people (text values, not colour alone), sign-ins per day, average session length, who is active now, per-person list with last seen; "Include master admin" toggle; empty state. Use the `dataviz` skill for any chart.

## Phase 5: User Story 4 - Sessions (P2)

**Goal**: list sessions with duration and status; who is online now.

**Independent test**: sign in, browse, sign out: one ended session; a second account left open shows active, then idle after 5 minutes.

- [x] T026 [P] [US4] Add `sessionStatus(session, now)` to `src/lib/admin-access-summary.ts`: `ended` when `endedAt` set (signed out), `expired` when not ended and now is past `startedAt` + 8 hours, `active` when last activity is within 5 minutes, otherwise `idle`; `durationMinutes` uses `endedAt`, or the expiry/last-activity for expired and the last activity for idle.
- [x] T027 [P] [US4] Extend `tests/unit/admin-access-summary.test.ts` with status and duration cases (boundaries at exactly 5 minutes and 8 hours).
- [x] T028 [US4] Add `listSessions(filters)` to `src/lib/admin-access-store.ts` (filters `username`, `status`, `from`, `to`, `includeMaster`, cursor paging) and create `src/app/api/admin/access-log/sessions/route.ts` per contracts (developer only).
- [x] T029 [US4] Add the Sessions view to `src/components/admin-access-log.tsx`: status chip with text, start, last activity, duration, IP, location, device; filters; "Include master admin" toggle; an "Active now" count at the top.

## Phase 6: User Story 6 - Health watch (P2)

**Goal**: failures reach the master bot immediately, grouped, and appear in a Health view.

**Independent test**: quickstart step 8.

- [x] T030 [P] [US6] Create `src/lib/health-report.ts` (pure core plus store call): `redact(message)` masks emails, phone-like and long digit sequences, truncates to 200 characters; `maskPath(path)` replaces ids with placeholders; `problemKey(kind, place, errorName)`; `shouldAlert(problem, now)` true for first occurrence, reopened, or when `lastAlertAt` is 15 minutes or more ago; `reportProblem({ kind, place, message, severity, username? })` upserts the `HealthProblem` (store `lastUsername` max 100, increment `count`, update `lastSeenAt`, reopen if resolved), sends via `sendMasterAlert` when `shouldAlert` (urgent marked in the text), and never throws.
- [x] T031 [P] [US6] Write `tests/unit/health-report.test.ts`: redaction of email/phone/ids, path masking, key stability, alert grouping (first sent, repeats inside 15 minutes not sent, one after 15 minutes, reopen alerts).
- [x] T032 [US6] Create `instrumentation.ts` (project root or `src/`, per Next.js 16 rules) exporting `onRequestError` that calls `reportProblem` with kind `server_error`, masked route path and error name; skip when the request is the access-log or activity endpoints to avoid loops; read no request body or headers.
- [x] T033 [US6] In `src/app/api/reservations/route.ts` call `reportProblem` inside `after()` (never awaited in the guest's path) with kind `reservation_failed`, severity `urgent`, in the existing failure `catch` (line near 119); no guest data in the message; the guest response is unchanged.
- [x] T034 [US6] In `src/lib/notifications.ts` call `reportProblem` with kind `notification_failed` where a channel result is already reported as failed (not for "skipped"); message names the channel and states the reservation is unaffected.
- [x] T035 [US6] Create `src/app/api/admin/access-log/health/route.ts` (GET open/resolved/all, paging) and `health/[id]/resolve/route.ts` (POST, 204, 404 if unknown), developer only.
- [x] T036 [US6] Add the Health view to `src/components/admin-access-log.tsx`: open/resolved list with kind, urgency (text), place, count, first and last seen, "Mark resolved" button, open-problem badge on the Access log nav item.

- [x] T036a [US6] Create `src/app/api/admin/health-report/route.ts` per contracts: signed-in admin only, validates `kind`, `area` (tab allowlist), `status` (500 to 599), caps `place`/`message` at 200 characters, redacts with `health-report.ts`, limits to 10 accepted per session per minute (in-memory per instance, so approximate, is acceptable), calls `reportProblem` with kind `admin_client_error` or `admin_api_error`, always returns 204.
- [x] T036b [US6] In `src/components/admin-back-office.tsx` add one effect installing `window` `error` and `unhandledrejection` listeners and a `window.fetch` wrapper that reports `/api/admin/**` responses with status 500 to 599 (not 4xx, not aborts); report through the original fetch so it cannot recurse, dedupe per (area, place, status) once per minute, restore everything on cleanup, never alter the response or throw.
- [x] T036c [P] [US6] Extend `tests/unit/health-report.test.ts` with the client-report validation helper (allowlisted area, status range, length caps, per-session rate limit) kept as a pure function in `src/lib/health-report.ts`.
- [ ] T036d [US6] Manual check: make an admin save route return 500 and throw in a screen handler; both reach the master bot and the Health view with area and username, and 4xx responses do not.

## Phase 7: User Story 3 - Session trail (P3)

**Goal**: open one session or person and see sign-ins and visits in order.

- [x] T037 [US3] Add `getSessionTrail(id)` and `getPersonTrail(username)` to `src/lib/admin-access-store.ts`; create `src/app/api/admin/access-log/sessions/[id]/route.ts` (404 if unknown, session plus its visits in time order) and `src/app/api/admin/access-log/people/[username]/route.ts` (that account's sessions, sign-ins and visits merged in time order, last 12 months, paged); both developer only.
- [x] T038 [US3] In `src/components/admin-access-log.tsx` open a trail from a session row (detail panel or page section) listing visits in order with times; a username in Sign-ins, Sessions and Overview opens that person's trail (sign-ins, sessions and visits in order); show the "New location" marker.

## Phase 8: User Story 5 - Private Telegram alerts for access (P3)

- [x] T039 [P] [US5] Add `buildAccessAlertText(event)` to `src/lib/master-alert.ts` (pure): username, time in Europe/Lisbon, IP, location, device, reason (new country, lock-out, master sign-in); no secrets. Cover it in `tests/unit/master-alert.test.ts`.
- [x] T040 [US5] In `src/app/api/admin/login/route.ts` send alerts after a successful response is prepared: new-country success, any successful sign-in by the developer role, and a lock-out the first time a failure pushes an address or username to its limit (add the limit-reached signal in `src/lib/admin-login-limit.ts`, one alert per lock-out, not per attempt). Never delay or fail the login; swallow errors; run the send inside `after()`.
- [ ] T041 [US5] Manual check with quickstart step 7 (alert arrives; unset env gives no error).

## Phase 9: Polish

- [x] T042 Audit the new UI with `web-design-guidelines` and `vercel-react-best-practices`; fix findings (focus states, 44px targets, contrast in both themes, no layout shift, lists not re-rendering on every poll).
- [x] T042a Document in `docs/` (new `docs/access-log.md`) what is stored (IP, approximate location, device, visits, errors), why, who can see it (master admin only), the 12-month retention and the master bot env vars (FR-017).
- [x] T043 Update `docs/design.md` if the Access log introduces new patterns, and add the feature to `CLAUDE.md` only if layout or commands changed (likely not).
- [x] T044 Run `npm run lint`, `npm test`, `npm run build`; fix failures.
- [ ] T045 Run the full quickstart on the throwaway database, including the regular admin 403 and the unset-env cases; record any gaps.

## Dependencies and order

- Phase 1 then Phase 2 block everything. T004/T005, T009/T010, T003 are parallel with each other; T006 before T007, T013, T014.
- **US1 (MVP)** depends only on Phase 2. **US2** depends on T022/T023 (beacon) and uses T018's shell. **US4** depends on T011 and T026. **US6** depends on T009 and the tab shell (T017/T018). **US3** depends on US4 sessions. **US5** depends on T009 and T013.
- US2, US4 and US6 are independent of each other after US1; US3 after US4; US5 after US1.

## Parallel examples

- After Phase 1: T004+T005, T009+T010 and T006+T007 can run at the same time.
- After US1: T020/T021 (summary), T030/T031 (health core) and T026/T027 (status) touch different files and run in parallel.

## Implementation strategy

1. Phases 1 to 3 give the MVP: sign-in log for the master admin only. Ship and check it on a real login.
2. Add health watch (US6) next since it protects reservations, then overview (US2) and sessions (US4).
3. Finish with trail (US3), access alerts (US5) and polish.

Files outside `specs/` change in this feature: `prisma/`, `src/lib`, `src/app/api/admin`, `src/components`, `instrumentation.ts`, `tests/unit`, `.env.example`.
