---

description: "Task list for Single reservation flow"
---

# Tasks: Single reservation flow

**Input**: Design documents from `/specs/008-single-reservation-flow/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/routes-and-redirects.md](contracts/routes-and-redirects.md), [quickstart.md](quickstart.md). Features 003-007 are merged into `main`; PR #14 (constitution 1.3.1) should be merged before T020.

**Tests**: No automated suite exists (constitution) and none was requested. Validation is the manual scenarios in [quickstart.md](quickstart.md), the read-only verify script, `npm run lint` (type errors show up after the old model is removed) and `npm run build`.

**Safety (read first)**:
- Prisma commands MUST get `DATABASE_URL` and `DIRECT_URL` from `.env.local` explicitly and the datasource line MUST read `127.0.0.1:54329 / tlaloc_dev` before anything is applied. A plain `prisma migrate` hits the production database.
- Do NOT run `prisma migrate dev` after the schema edit: the model rename would be proposed as DDL. Use `prisma generate`, and check with `prisma migrate diff` (explicit env) that the schema and the database agree.
- Production is changed only in T023, with the owner's explicit approval, after the code is deployed. Nothing is dropped or updated in production by this feature.
- `.env.local` has real Telegram and Resend settings: use `delivered@resend.dev` as the guest email in tests.

**Design**: No visual or copy change. The only UI-facing work is removing version branches and the mechanical CSS scope rename; check both admin themes on screenshots. Use `web-design-guidelines` and `vercel-react-best-practices` only on files whose UI code changes materially (T013/T014).

**Format**: `- [ ] [ID] [P?] [Story] Description with file path`. `[P]` = different file, no dependency on an unfinished task.

## Phase 1: Setup

- [X] T001 Confirm the working tree is on `008-single-reservation-flow`, `tlaloc-dev-pg` is running, and `npm run dev` starts; no code change
- [X] T002 Seed the local database for testing per [quickstart.md](quickstart.md): 3 fake rows in the legacy `"Reservation"` table (two with occasion and notes, one with neither, one sharing a phone number with a current reservation), 2 reward codes pointing at them with version label `v1`, and record the local reward totals by status; no repository file changes (SQL run with `docker exec`)

## Phase 2: Foundational (blocks all user stories)

- [X] T003 In `prisma/schema.prisma` rename model `ReservationV2` to `Reservation` with `@@map("ReservationV2")`, and rename the old model `Reservation` to `LegacyReservation` with `@@map("Reservation")` (kept unused so the table stays in the schema); run `prisma generate` (not `migrate dev`); confirm with `prisma migrate diff --from-schema-datasource --to-schema-datasource` using the explicit local variables that there is no DDL. Do the other tasks only after this (the generated client changes names)
- [X] T004 Create `prisma/migrations/<timestamp>_copy_legacy_reservations/migration.sql` per the mapping in [data-model.md](data-model.md): `INSERT INTO "ReservationV2" (...) SELECT ... FROM "Reservation" ON CONFLICT ("id") DO NOTHING` with `fullName` = trimmed first + last, `otherInfo` = non-empty occasion and notes joined with " / " (else NULL), `isTest` false, `archivedAt` and `guestConfirmationEmailSentAt` NULL, `updatedAt` = `createdAt`; no UPDATE, DELETE or DDL. Apply it to the local database only (explicit variables), then apply it again and confirm nothing changes. Depends on T003
- [X] T005 [P] Create `scripts/verify-reservation-copy.mjs` (read-only; reads `DATABASE_URL` or `DIRECT_URL` from the environment, never prints secrets or guest data): prints counts of the legacy table and the single table, how many legacy ids are missing from the single table, how many reward-code reservation references (origin and used-by) resolve in the single table versus before, and reward totals by status; exits non-zero if any legacy id is missing or any previously resolving reference no longer resolves. Depends on T003

**Checkpoint**: Local copy works, runs twice safely, and the verify script passes locally.

## Phase 3: User Story 1 - Everything keeps working, nothing visible changes (Priority: P1) 🎯 MVP

**Goal**: One store, one set of types, one booking endpoint, one admin route set and one admin UI path; behaviour identical.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 3, 6 and 7.

- [X] T006 [US1] In `src/lib/types.ts` keep one set of types: `ReservationPayload` and `ReservationRecord` with the current shape (fullName, otherInfo, optional email, archivedAt, ...); delete the first-system `ReservationPayload`/`ReservationRecord`, the `ReservationV2*` types and the `ReservationRequest*` aliases; update imports project-wide as the following tasks proceed
- [X] T007 [US1] Make `src/lib/reservation-v2-store.ts` the only store: move it to `src/lib/reservation-store.ts` (deleting the old first-system store and the `reservation-request-store.ts` re-export shim), rename `ReservationV2`/`reservationV2`/`...V2...` identifiers to plain names (`createReservation`, `listReservations`, `updateReservationStatus`, `markReservationAsRead`, `getReservationById`, `confirmReservationIfNew`, `claimGuestConfirmationEmail`, `listNewReservationSummaries` without a `version` field, ...), keep all behaviour byte-for-byte; update every importer. Depends on T003, T006
- [X] T008 [P] [US1] Merge `src/lib/reservation-v2-availability.ts` and `src/lib/reservation-request-availability.ts` (shim) into `src/lib/reservation-availability.ts` with plain names; delete the old files; update importers. Depends on T007
- [X] T009 [US1] In `src/lib/reward-store.ts` read identities from the single table only, drop the `version` field and parameter (`syncRewardCodesForReservation(reservationId)`, `findReservationIdentity(id)`), stop writing `originReservationVersion`/`usedByReservationVersion` (leave the columns; tolerate existing "v1"/"v2" labels when reading and never show them); update the callers (confirm flow, status route, redeem route `src/app/api/admin/reward-codes/redeem/route.ts`). Reward counting logic itself MUST NOT change. Depends on T007
- [X] T010 [P] [US1] In `src/lib/notifications.ts` delete the first-system email, WhatsApp and Telegram senders and rename the `V2`/`Request` ones to plain names (`sendReservationEmails`, `sendReservationWhatsApp`, `sendReservationTelegram`); in `src/lib/admin-events.ts` drop `reservationVersion`; in `src/lib/reservation-guest-confirmation.ts` and `src/lib/prisma.ts` (stale-client guard) use the plain names. Depends on T007
- [X] T011 [US1] Public booking API: `src/app/api/reservations/route.ts` keeps only the current request shape (reject the first/last-name shape with `400` and a clear error, nothing saved), remove its admin `GET` (the admin list moves in T012), call the plain store and senders; keep `src/app/api/reservations/availability/route.ts` as the single availability endpoint on the merged module; delete `src/app/api/reservations-v2/route.ts` and `src/app/api/reservations-v2/availability/`. Depends on T007, T008, T010
- [X] T012 [US1] Admin API: one set under `src/app/api/admin/reservations/`: `route.ts` (list and create, from the current second-system routes), `[id]/route.ts`, `[id]/status/route.ts` (this one also triggers `notifyGuestConfirmed` as today), keep `new/route.ts` and `archive-tests` on the plain store; delete `src/app/api/admin/reservations-v2/**` and the first-system handlers; every handler keeps its `isAdminRequestAuthenticated()` check. Depends on T007, T009, T010
- [X] T013 [US1] In `src/components/admin-back-office.tsx` remove all first-system branches and state: load the list from one endpoint, use one set of admin URLs (`/api/admin/reservations...`), remove version based URL selection, `version` fields and labels, and the first-system form/fields (first name, last name, occasion) so only the current fields remain; keep every other behaviour (filters, calendar, metrics, rewards, notifications). Make the change in small steps and re-run `npx tsc --noEmit` after each. Depends on T012
- [X] T014 [P] [US1] Update `src/components/admin-reservation-card.tsx` (`CardReservation` with `fullName` and notes, no `version`, no first/last name), `src/components/admin-alert.tsx`, `src/components/admin-shell.tsx`, `src/components/admin-today.tsx`, `src/components/admin-calendar.tsx` and any other component that still references the first-system shape or a version; the polling/realtime handling in the back office no longer carries a version. Depends on T012
- [X] T015 [US1] Verify locally with the seeded data ([quickstart.md](quickstart.md) 3, 6, 7): booking in en and pt (availability, staff alerts, guest email, legacy-shape POST rejected), admin walkthrough in both themes (list shows the copied legacy rows as history, status changes, archive, manual new reservation, rewards lookup and redeem of a code tied to a copied booking), reward totals by status equal to the T002 record, `npx tsc --noEmit` and `npm run lint` clean. Fix gaps. Depends on T013, T014

**Checkpoint**: The app has a single reservation code path and passes the walkthrough.

## Phase 4: User Story 2 - Old bookings and old links still work (Priority: P1)

**Goal**: Every previously issued link and address still lands correctly; legacy bookings open like any other.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 1, 4 and 5.

- [X] T016 [US2] Confirmation flow: in `src/lib/reservation-confirm-flow.ts` drop `ConfirmKind` and the first-system loader (one loader, same states); in `src/lib/reservation-confirmation.ts` generate links as `${base}/en/confirm/<token>`; `src/app/api/reservation-confirmation/route.ts` takes `{ token }` and ignores a legacy `kind`; move the page to `src/app/[locale]/confirm/[...parts]/page.tsx` using the last path segment as the token (404 for an empty path); `src/components/confirm-reservation.tsx` stops sending `kind`; `src/app/robots.ts` still disallows `/en/confirm` and `/pt/confirm`. Depends on T007, T009
- [X] T017 [P] [US2] In `next.config.ts` add `redirects()` (temporary 307, like today) per [contracts/routes-and-redirects.md](contracts/routes-and-redirects.md): `/:locale/reserve-v2` to `/:locale/reserve`; `/:locale/confirm/:kind(v1|v2)/:token` to `/:locale/confirm/:token`; `/api/reservations/confirm` and `/api/reservations-v2/confirm` with a `token` query to `/en/confirm/:token`, and without a token to `/en/confirm/invalid`; delete `src/app/[locale]/reserve-v2/`, `src/app/api/reservations/confirm/route.ts` and `src/app/api/reservations-v2/confirm/route.ts`. Depends on T016
- [X] T018 [US2] Verify ([quickstart.md](quickstart.md) 1, 4, 5): all four old confirm link forms and the new form open the confirmation page for both a current booking and a copied legacy booking (and still show invalid/expired/not-found/already-confirmed states correctly); Confirm works and sends the guest email once; `/en/reserve-v2` and `/pt/reserve-v2` land on `/reserve`; the copied bookings appear with merged name and notes. Depends on T016, T017

**Checkpoint**: Quickstart 1, 4, 5 pass.

## Phase 5: User Story 3 - One reservation concept, safe rollout (Priority: P2)

**Goal**: No version names anywhere except the planned exceptions; docs and constitution match.

**Independent Test**: [quickstart.md](quickstart.md) scenario 8.

- [X] T019 [P] [US3] Rename the admin CSS scope class `admin-v2` to `admin-ui` everywhere (`src/app/admin/admin.css`, `src/app/admin/login/page.tsx`, `src/components/admin-page-header.tsx` and any other file; first confirm `admin-ui` is not already used), update the comment in `src/app/globals.css`, then check the admin (Today, Reservations, Notifications, login) in light and dark at desktop and 390px on screenshots
- [ ] T020 (docs done; constitution Principle V waits for PR #14) [P] [US3] Docs and guidance: update `CLAUDE.md`, `docs/design.md` and `scripts/preview-emails.mjs` (sample Confirm link to the new form) so they describe a single reservation flow; amend `.specify/memory/constitution.md` Principle V ("Reservation v1 and v2 coexist..." becomes a single flow, with the legacy table kept unused until a later cleanup) and bump to 1.4.0 (minor) with last amended 2026-12-06, via `/speckit-constitution`
- [X] T021 [US3] Audit leftovers: `grep -rniE "v1|v2|reservation-v2|reservations-v2|ReservationV2"` over `src`, `scripts`, `docs`, `CLAUDE.md`, `messages` and `.specify/memory`; the only allowed hits are the redirect table in `next.config.ts`, the `LegacyReservation` model and its table mapping, the table mapping of the single model, the two ignored reward columns, the `-v2` favicon and icon file names, and `specs/` history; fix everything else. Depends on T013-T020

## Phase 6: Polish and rollout

- [X] T022 Run `npm run lint` and `npm run build`; fix failures. Walk through every scenario in [quickstart.md](quickstart.md) and tick the acceptance scenarios in [spec.md](spec.md). Depends on all above
- [ ] T023 Production rollout, only with the owner's explicit approval at each step, in this order: (a) read-only snapshot of reward code totals by status and the verify-script counts on production; (b) merge and let Vercel deploy the code (no schema DDL); (c) immediately apply the copy migration to production with explicit variables after `migrate status` shows exactly that one pending migration and the datasource line is checked; (d) run `scripts/verify-reservation-copy.mjs` against production; (e) re-snapshot reward totals and compare; (f) avoid changing reservation statuses between (b) and (c). Not part of the merge itself
- [ ] T024 Later, separate feature (not here): drop the `LegacyReservation` table and the two unused reward columns after a safe period

## Dependencies and order

- T001 -> T002 -> T003 -> T004 (and T005 in parallel) -> T006 -> T007 -> (T008, T010 parallel) -> T009, T011, T012 -> T013 (T014 parallel) -> T015.
- US2: T016 needs T007 and T009; T017 after T016; T018 last.
- US3: T019 and T020 can run any time after T015 (T020's constitution step after PR #14 merges); T021 after all code tasks.
- MVP: Phases 2 and 3 plus US2 (T016-T018) are one deliverable; do not merge US1 without US2, since the old confirm links must keep working.
- Files edited by several tasks, do in order: `reservation-store.ts` (T007), `reward-store.ts` (T009), `admin-back-office.tsx` (T013).

## Implementation strategy

1. Schema mapping, copy migration and verify script, proven locally (Phase 2).
2. Collapse the code to one path in small steps, type-checking after each (US1).
3. Redirects and the confirm page for old links (US2).
4. Naming, docs and constitution clean-up (US3).
5. Lint, build, walkthrough, then the owner-approved production rollout (T023).
