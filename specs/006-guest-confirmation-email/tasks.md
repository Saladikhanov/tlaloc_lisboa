---

description: "Task list for Optional guest email and automatic confirmation email"
---

# Tasks: Optional guest email and automatic confirmation email

**Input**: Design documents from `/specs/006-guest-confirmation-email/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/reservation-email-contract.md](contracts/reservation-email-contract.md), [quickstart.md](quickstart.md). Features 003-005 are merged into `main`; this branch is based on it.

**Tests**: No automated suite exists (constitution) and none was requested. Validation is the manual scenarios in [quickstart.md](quickstart.md), the email preview script, `npm run lint` and `npm run build`.

**Design and audit**: The form change and the email are UI work: use the `frontend-design` skill (stay inside the existing form styles and the feature 004 email palette). After building, audit `src/components/reserve-flow.tsx` changes with `web-design-guidelines` and `vercel-react-best-practices` (CLAUDE.md); ignore the guideline that asks for Title Case. Copy is sentence case, en/pt.

**Format**: `- [ ] [ID] [P?] [Story] Description with file path`. `[P]` = different file, no dependency on an unfinished task.

## Phase 1: Setup

- [X] T001 Confirm the working tree is on `006-guest-confirmation-email`, the throwaway database `tlaloc-dev-pg` is running (start with `docker start tlaloc-dev-pg` if not), and `npm run dev` starts; no code change

## Phase 2: Foundational (blocks all user stories)

- [X] T002 In `prisma/schema.prisma` add `guestConfirmationEmailSentAt DateTime?` to `ReservationV2`; create the migration with `npm run prisma:migrate` (name `add_guest_confirmation_sent`), additive and nullable only; regenerate the client
- [X] T003 [P] Create `src/lib/email-validation.ts`: pure `isValidEmail(value: string): boolean` (trim, max 254 characters, exactly one `@`, non-empty local part, domain with a dot and no spaces); no dependency; importable from client and server
- [X] T004 [P] In `src/lib/email-templates.ts` add `buildGuestConfirmedEmail(input: EmailReservation): BuiltEmail` reusing the feature 004 layout, palette, dark-mode styles and escaping: subject `Reservation confirmed - Tláloc Restaurant` / `Reserva confirmada - Tláloc Restaurant` by `input.locale`; greeting by first name, a clear "your table is confirmed" line, rows for date, time, guests, address and phone, a line to contact the restaurant for changes, no button; plain-text alternative. Apply `frontend-design`

**Checkpoint**: Column exists, validation helper and email template exist.

## Phase 3: User Story 1 - Optional email, staff see who has none (Priority: P1) 🎯 MVP

**Goal**: Email stays optional but must be valid when given; staff can see which guests have no email.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 1 and 2.

- [X] T005 [US1] In `src/lib/reservation-v2-store.ts` `createReservationV2`: keep the email optional but throw if a non-empty email fails `isValidEmail`; store it trimmed (empty stays `null`). Depends on T003
- [X] T006 [US1] In `src/app/api/reservations/route.ts` new-shape branch: when `email` is non-empty and invalid, reject with `400 { error: <localized en/pt>, code: "invalid_email" }` before availability is checked or anything is saved; empty is accepted. Depends on T003
- [X] T007 [US1] In `src/components/reserve-flow.tsx`: change the email label hint from a bare "optional" to a benefit nudge that is still clearly optional (en: "Email (optional, for an instant confirmation)"; pt equivalent), validate non-empty email with `isValidEmail` before submit with a visible field error and focus like name and phone, add en/pt messages, map `code: "invalid_email"` from the server to the field, and make the success copy (en/pt) depend on whether an email was given (confirmation email will follow vs the restaurant will contact you by phone). Depends on T003
- [X] T007a [US1] Add the staff "No email, contact by phone" note (en/pt, with an icon or text so it is not colour-only): add `hasEmail: boolean` to `ConfirmSummary` in `src/lib/reservation-confirm-flow.ts` (set from the v2 row; v1 `true`/unused; never expose the address), show it in `src/components/confirm-reservation.tsx` (add a `ConfirmPage` message key in `messages/en.json` and `messages/pt.json`) and on `src/components/admin-reservation-card.tsx` (use the admin message mechanism that file already uses). Apply `frontend-design`. Depends on T005

**Checkpoint**: Quickstart 1-2 and 7 pass.

## Phase 4: User Story 2 - Guest is emailed when staff confirm (Priority: P1)

**Goal**: The first confirmation of a reservation sends the guest the confirmed email, from the staff page and from the admin.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 3 and 5.

- [X] T008 [US2] In `src/lib/notifications.ts` add an exported `sendGuestConfirmedEmail(reservation: ReservationV2Record): Promise<NotificationStatus>` that builds `buildGuestConfirmedEmail(toEmailReservationV2(reservation))` and sends it to the guest only, using the existing SMTP config, timeouts and "skipped" reason; never throws; logs `[email] confirmation failed: ...` without the address or secrets. Reuse the transport code (extract a small shared helper if needed). Depends on T004
- [X] T009 [US2] In `src/lib/reservation-v2-store.ts` add `claimGuestConfirmationEmail(id): Promise<ReservationV2Record | null>`: `updateMany` with `{ id, status: "confirmed", archivedAt: null, email: { not: null }, guestConfirmationEmailSentAt: null }` setting the timestamp to now; when the count is 1 re-read and return the record, else `null`; and `releaseGuestConfirmationEmail(id)` setting it back to `null`. Include the new field in the Prisma record mapping only if the type needs it. Depends on T002
- [X] T010 [US2] Create `src/lib/reservation-guest-confirmation.ts`: `notifyGuestConfirmed(id: string): Promise<void>` that claims (T009), sends (T008), and on `sent: false` releases the claim; wraps everything in try/catch, never throws, logs only the reservation id. Depends on T008, T009
- [X] T011 [P] [US2] In `src/app/api/reservation-confirmation/route.ts`: when `kind` is `v2` and the result state is `confirmed`, schedule `notifyGuestConfirmed(id)` with `after()` from `next/server` so the response is not delayed (get the id from the verified token via `verifyReservationConfirmToken`; or have `confirmReservation` return it). Depends on T010
- [X] T012 [P] [US2] In `src/app/api/admin/reservations-v2/[id]/status/route.ts`: after a successful `updateReservationV2Status`, when `status === "confirmed"` schedule `notifyGuestConfirmed(id)` with `after()`; response unchanged. Depends on T010

**Checkpoint**: Quickstart 3 and 5 pass.

## Phase 5: User Story 3 - Once only, never blocks (Priority: P2)

**Goal**: No duplicates and no effect on the confirmation when mail fails.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 4, 6 and 7.

- [X] T013 [US3] Verify the once-only rules end to end against the dev database: double-tap, reload, admin new -> confirmed toggle, two simultaneous confirms (two parallel requests), cancelled/no-show/archived rows, and a row with no email; fix `claimGuestConfirmationEmail` conditions if any case sends twice or sends when it should not. Depends on T011, T012
- [X] T014 [US3] Verify failure handling: with SMTP unset and with a wrong password, confirming still returns the normal success state quickly, the log line contains no address or secret, and the claim is released (column `null`) so a later confirm sends once SMTP is restored. Depends on T011, T012

## Phase 6: Polish and cross-cutting

- [X] T015 [P] Extend `scripts/preview-emails.mjs` with the confirmed email (en and pt, HTML and text) and check it at 600px and 375px in light and dark; add the new text/background pairs to `scripts/check-contrast.mjs` if any new colours are used and run it. Depends on T004
- [X] T016 [P] Add a short "Guest confirmation email (feature 006)" section to `docs/design.md`; update `.env.example` only if a new variable was introduced (none planned)
- [X] T017 Audit the `reserve-flow.tsx`, `confirm-reservation.tsx` and admin card changes with `web-design-guidelines` and `vercel-react-best-practices`, fix real findings
- [X] T018 Run `npm run lint` and `npm run build`; fix failures. Then walk through every scenario in [quickstart.md](quickstart.md) and tick the acceptance scenarios in [spec.md](spec.md). Depends on all above
- [ ] T019 Owner-side check on the live site once deployed (needs the Vercel env vars and the new migration applied): book with a real inbox, confirm from the Telegram alert, confirm the guest email arrives once. Not blocking the merge

## Dependencies and order

- T001 -> T002 -> Foundational (T003-T004 parallel) -> US1 (T005-T007a) and US2 (T008-T012) -> US3 (T013-T014) -> Polish.
- US1 and US2 touch different files and can proceed in parallel after Phase 2, except T005 and T009 both edit `reservation-v2-store.ts` (do them in order).
- MVP: Phase 2 + US1 + US2. US3 is verification and hardening of what US2 builds.

## Implementation strategy

1. Land the column, helper and template (Phase 2).
2. Validate the optional email and show staff who has none (US1), test locally.
3. Add the send path (US2), test with a real inbox.
4. Verify once-only and failure behaviour (US3), then polish and open the PR.
