---

description: "Task list for Branded reservation emails"
---

# Tasks: Branded reservation emails

**Input**: Design documents from `/specs/004-branded-reservation-emails/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/email-content.md](contracts/email-content.md), [quickstart.md](quickstart.md). Feature 003 (v2 confirm route) must be present on the branch; it is.

**Tests**: No automated suite exists (constitution) and none was requested. Validation is the manual scenarios in [quickstart.md](quickstart.md), the preview script, `node scripts/check-contrast.mjs`, `npm run lint` and `npm run build`.

**Design**: Use the `frontend-design` skill for the visual pass on the templates, and check the result in Chrome (375 px and 600 px, dark mode, images blocked). Copy style: sentence case, no emoji, no gradients (see `docs/design.md`).

**Format**: `- [ ] [ID] [P?] [Story] Description with file path`. `[P]` = different file, no dependency on an unfinished task.

## Phase 1: Setup

- [X] T001 [P] Export `resolveAppBaseUrl` from `src/lib/reservation-confirmation.ts` (currently a private function) so emails can build the logo and site URLs from the same base URL as the confirm links

## Phase 2: Foundational (blocks all user stories)

- [X] T002 Create `src/lib/email-templates.ts` as a pure module: no `@/` imports (so a script can load it directly; use relative imports only, e.g. `./contact` for `LANDLINE_DISPLAY`/`LANDLINE_TEL`). Export `escapeHtml` and the shared building blocks per [contracts/email-content.md](contracts/email-content.md): document shell with `<meta name="color-scheme" content="light dark">`, `<meta name="supported-color-schemes" content="light dark">` and a `<style>` block with `@media (prefers-color-scheme: dark)` overrides; hidden preheader; teal header band with 48 px circular mascot `${baseUrl}/icon-192.png` (`alt="Tláloc"`) beside a text wordmark; teal footer band with "R. do Cruzeiro 1, Alcântara, Lisboa", phone as `tel:` link and site link; details table (label/value rows, hairline `#D3D9D7`, omit Notes row when empty). Table layout, inline styles, system font stack `"Helvetica Neue", Helvetica, Arial, sans-serif`, 600 px max width, no `rgba`, no gradients, no emoji. Export the `EmailReservation` input type from [data-model.md](data-model.md)
- [X] T003 Create `scripts/preview-emails.mjs` (run with `node scripts/preview-emails.mjs <output-dir>`; `.mjs` like `scripts/check-contrast.mjs`, so it is not type-checked by the build): import `src/lib/email-templates.ts` and write guest-en, guest-pt and staff HTML plus the text parts to the given directory, using sample data and a hostile-text sample (name `<b>x</b> & "y"`, 5000-character notes). Depends on T002 exports; extend it as T005/T008 add builders

**Checkpoint**: The shared layout renders (blocks visible in a browser) and the preview script runs.

## Phase 3: User Story 1 - Guests receive a branded reservation email (Priority: P1) 🎯 MVP

**Goal**: The guest email looks like Tláloc, in the guest's language, with details and the restaurant footer; plain-text twin included.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 1-6 for the guest email, then a real booking in each language through each flow.

- [X] T004 [US1] In `src/lib/email-templates.ts` add `buildGuestEmail(input: EmailReservation)` returning `{ subject, html, text }`. Subjects unchanged: `Reservation received - Tláloc Restaurant` / `Reserva recebida - Tláloc Restaurant`. Copy exactly as in [contracts/email-content.md](contracts/email-content.md) (greeting `Hi {name},` / `Olá {name},` with the accent fixed from today's "Ola"; headline; "We will confirm it shortly. If you need to change anything, call us." and the Portuguese equivalent; labels Name/Date/Time/Guests/Phone/Notes and Nome/Data/Hora/Convidados/Telefone/Notas). "Notes: truncated to 500 characters"; every interpolated value through `escapeHtml`; the text part mirrors all details and the footer lines
- [X] T005 [US1] In `src/lib/notifications.ts` add two normalizers returning `EmailReservation`: one for the legacy record (`firstName`/`lastName`, notes = occasion and notes joined with " / ") and one for the v2 record (`fullName`, notes = `otherInfo`), per the mapping table in [data-model.md](data-model.md); pass `baseUrl` from `resolveAppBaseUrl()`
- [X] T006 [US1] In `src/lib/notifications.ts` make `sendReservationEmails` (legacy) and `sendReservationV2Emails` (v2/new shape) build the guest message with `buildGuestEmail` and send `html` and `text` (replace the inline `guestText`); still sent only when the guest has an email address; recipients and subjects unchanged
- [X] T007 [US1] Run [quickstart.md](quickstart.md) scenarios 1-4 and 6 for the guest email: preview at 600 px and 375 px, dark mode emulated, logo request blocked, text part; adjust the template until it looks right (apply the `frontend-design` skill here)

**Checkpoint**: Guests get the branded email in both languages in both flows. This is the MVP.

## Phase 4: User Story 2 - Staff get a branded alert with a prominent Confirm button (Priority: P1)

**Goal**: The staff email uses the same style, shows details first and a Confirm button for bookings from both flows.

**Independent Test**: [quickstart.md](quickstart.md) scenario 7 (staff part): book in each flow, tap Confirm in the email, the booking becomes confirmed.

- [X] T008 [US2] In `src/lib/email-templates.ts` add `buildStaffEmail(input: EmailReservation & { confirmUrl: string })` returning `{ subject, html, text }`: subject `New reservation request`; headline "New reservation request"; details table with phone as `tel:` link (digits and `+` only); a bulletproof Confirm button (table cell with `bgcolor="#D62F25"`, `<a>` with white text, padding, 2 px radius, min height 44 px, full width below 480 px); under it "If the button does not work, open this link:" and the URL as text; plain text ends with "Confirm reservation:" and the URL. English only
- [X] T009 [US2] In `src/lib/notifications.ts` build the staff message with `buildStaffEmail` in both email functions, with `confirmUrl` from `createReservationConfirmUrl(id)` for the legacy flow and `createReservationV2ConfirmUrl(id)` for the v2/new-shape flow (the second flow had no Confirm button before). Same recipient (`RESERVATION_NOTIFY_EMAIL`)
- [ ] T010 [US2] (visual pass and real sends done for all three paths; Confirm tap on an HTTPS deployment still to verify) Add the staff variant to the visual pass (scenarios 1-4, 6 for the staff email) and do a real send for both flows; on an HTTPS deployment confirm that the Confirm button confirms a legacy booking and a new-shape booking (scenario 7)

**Checkpoint**: Staff alerts are branded and actionable in both flows.

## Phase 5: User Story 3 - Emails never get in the way of bookings (Priority: P2)

**Goal**: Same recipients and counts, no slower, and email problems never fail a saved booking.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 5, 7 (counts) and 8.

- [X] T011 [US3] In `src/lib/notifications.ts` make both email functions best-effort: build both messages first, send guest and staff concurrently with `Promise.allSettled`, `console.warn("[email] failed: <short reason>")` for each failed send (never log the SMTP password or full error objects), and return `{ channel: "email", sent: false, reason }` if any send failed or `{ channel: "email", sent: true }` otherwise. The functions MUST NOT throw. Keep the existing "skipped" result when SMTP settings are missing
- [X] T012 [US3] Remove the now-unused `reservationSummary` and `reservationV2Summary` helpers from `src/lib/notifications.ts` (check `rg` for other users first)
- [X] T013 [US3] Run [quickstart.md](quickstart.md) scenario 5 (hostile text: no injected markup or links in either email, notes truncated), scenario 7 counts (one guest email only when an address is given, exactly one staff email) and scenario 8 (wrong SMTP password: 201, booking saved, `[email] failed:` logged, then restore the password)

**Checkpoint**: Emails are safe, quick and can no longer turn a saved booking into a 500.

## Phase 6: Polish & Cross-Cutting

- [X] T014 Run `node scripts/check-contrast.mjs` and add the email dark-mode pairs from [contracts/email-content.md](contracts/email-content.md) (paper on #12404F, #C9D3D6 on #12404F, lime on teal, #4F6168 on paper) to `scripts/check-contrast.mjs`; all pairs must pass
- [X] T015 Check output size: each rendered HTML file under 30 KB (`wc -c` on the preview output)
- [X] T016 Run `npm run lint` and `npm run build`; fix issues in the files touched by T001-T012
- [X] T017 Add a short "Emails" section to `docs/design.md`: email palette and dark pairs, system font stack and why, logo handling, button style (owner-facing decisions, not code)
- [ ] T018 Owner check (SC-006): view a real send in Gmail (phone and web), Apple Mail and, if available, Outlook; confirm it feels like the same brand; list anything to adjust
- [ ] T019 Commit on `004-branded-reservation-emails` (merge feature 003 first); production needs no new environment variables

## Dependencies & Execution Order

- Setup (T001) and Foundational (T002-T003) → US1 (T004-T007) → US2 (T008-T010) → US3 (T011-T013) → Polish (T014-T019).
- T001 and T002 are parallel (different files). T004, T008 and T002 all edit `src/lib/email-templates.ts`; T005, T006, T009, T011, T012 all edit `src/lib/notifications.ts`; run each group in order.
- US2 reuses the layout from US1, so it follows US1. US3 changes how both emails are sent, so it comes after both messages exist.
- T014 and T017 are independent of each other and can run together after US2.

## Parallel Example

```text
At start:    T001 (reservation-confirmation.ts)  ||  T002 (email-templates.ts)
After US2:   T014 (check-contrast.mjs)           ||  T017 (docs/design.md)
```

## Implementation Strategy

1. Build the shared layout and preview loop, then the guest email (MVP) and review it visually.
2. Add the staff email with Confirm for both flows.
3. Add best-effort sending and cleanup, then polish, owner client check and commit.
4. Do not deploy US1/US2 without US3: the unescaped-HTML and throwing-email problems are fixed there.

## Out of Scope (tracked separately)

- New emails ("confirmed", "cancelled"), changes to subjects, senders or recipients, Telegram/WhatsApp styling, the mascot as a large illustration, web fonts in email.
