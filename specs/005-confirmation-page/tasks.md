---

description: "Task list for Reservation confirmation page"
---

# Tasks: Reservation confirmation page

**Input**: Design documents from `/specs/005-confirmation-page/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/confirmation-page.md](contracts/confirmation-page.md), [contracts/confirmation-api.md](contracts/confirmation-api.md), [quickstart.md](quickstart.md). Features 003 and 004 are merged into `main`; this branch is up to date with it.

**Tests**: No automated suite exists (constitution) and none was requested. Validation is the manual scenarios in [quickstart.md](quickstart.md), `npm run lint` and `npm run build`.

**Design and audit**: Use the `frontend-design` skill for the page (public-site design system, mascot for "booking confirmed", sentence case, bilingual). After building, audit with `web-design-guidelines` and `vercel-react-best-practices` (CLAUDE.md); ignore the guideline that asks for Title Case.

**Format**: `- [ ] [ID] [P?] [Story] Description with file path`. `[P]` = different file, no dependency on an unfinished task.

## Phase 1: Setup

- [X] T001 Confirm the working tree is on `005-confirmation-page` and up to date with `main` (it includes `src/lib/email-templates.ts` and the v2 confirm route), the throwaway database `tlaloc-dev-pg` is running, and `npm run dev` starts; no code change

## Phase 2: Foundational (blocks all user stories)

- [X] T002 [P] In `src/lib/reservation-store.ts` add `getReservationById(id)` (returns the record or `null`) and `confirmReservationIfNew(id)`: `updateMany({ where: { id, status: "new" }, data: { status: "confirmed" } })`, then `syncRewardCodesForReservation("v1", id)` only when a row changed; returns the number of rows changed
- [X] T003 [P] In `src/lib/reservation-v2-store.ts` add `getReservationV2ById(id)` (returns the record including `archivedAt`, or `null`) and `confirmReservationV2IfNew(id)`: `updateMany({ where: { id, status: "new", archivedAt: null }, data: { status: "confirmed" } })`, then `syncRewardCodesForReservation("v2", id)` only when a row changed; returns the number of rows changed
- [X] T004 Create `src/lib/reservation-confirm-flow.ts` (business rules, no HTTP): export types `ConfirmKind = "v1" | "v2"`, `ConfirmSummary` (name, date, time, guests, phone, notes), `ConfirmState` (`review | confirmed | already_confirmed | cancelled | no_show | archived | invalid | not_found | error`) and `ConfirmResult = { state, summary? }`; export `loadConfirmation(kind, token)` and `confirmReservation(kind, token)` implementing the rules in [data-model.md](data-model.md). Check order: token (`verifyReservationConfirmToken`) → found → archived (v2) → status. `confirmReservation` runs the conditional update from T002/T003 then re-reads the row to derive the state (so a second press returns `already_confirmed`, never an error). Summary for v1: name = first + last, notes = occasion and notes joined with " / "; for v2: name = fullName, notes = otherInfo. No summary for `invalid` or `not_found`. Wrap in try/catch returning `{ state: "error" }`; never log the token. Depends on T002, T003
- [X] T005 [P] In `messages/en.json` and `messages/pt.json` add the `ConfirmPage` namespace with every key from [contracts/confirmation-page.md](contracts/confirmation-page.md) (titles and bodies for all nine states, button labels `Confirm reservation` / `Confirmar reserva`, `Try again` / `Tentar novamente`, `Confirming...` / `A confirmar...`, `Open the admin` / `Abrir o admin`, details labels, generic page title); remove the three unused keys `ReservePage.confirmSuccess`, `confirmInvalid` and `confirmError` (check with a search that nothing reads them)

**Checkpoint**: The flow functions can be called and both locales have all strings.

## Phase 3: User Story 1 - Review and confirm a booking from the alert (Priority: P1) 🎯 MVP

**Goal**: The Confirm link opens a page that shows the booking and changes nothing until the Confirm button is pressed; pressing it confirms and shows a clear success state.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 1, 2, 3, 11 and 12 for a v1 and a v2 booking.

- [X] T006 [P] [US1] Create `src/app/api/reservation-confirmation/route.ts` per [contracts/confirmation-api.md](contracts/confirmation-api.md): `POST { kind, token }` → `confirmReservation`; always JSON `{ state, summary? }` with `Cache-Control: no-store`; `400 { state: "invalid" }` for a malformed body or unknown `kind`; `500 { state: "error" }` on unexpected failure; keep the route thin
- [X] T007 [P] [US1] In `src/lib/reservation-confirmation.ts` change `createReservationConfirmUrl` and `createReservationV2ConfirmUrl` to return `${resolveAppBaseUrl()}/en/confirm/v1/${encodeURIComponent(token)}` and `.../en/confirm/v2/...` (token in the path so the language switch keeps it); the email and Telegram code needs no edit
- [X] T008 [US1] Create `src/app/[locale]/confirm/[kind]/[token]/page.tsx` (server component): await `params`, `notFound()` for an unknown `kind`, `setRequestLocale`, call `loadConfirmation(kind, token)`; `generateMetadata` returns a generic translated title, `robots: { index: false, follow: false }`, `referrer: "no-referrer"` and no Open Graph or description containing booking data; render `PublicNav`, `main#main-content.site-shell` and the client component from T009 with the state, summary, kind and token. Depends on T004, T005
- [X] T009 [US1] Create `src/components/confirm-reservation.tsx` (client component, `useTranslations("ConfirmPage")`): review state with heading, the line "Nothing changes until you press the button", the details list (Name, Date written out in the page language, Time, Guests, Phone as `tel:` link, Notes with a dash when empty), and the Confirm button (`btn btn-primary`); pressing it `POST`s to `/api/reservation-confirmation`, disables the button and shows "Confirming..." until the response, then switches to the returned state without reloading; success uses the `status-band` pattern with the mascot (`/mascot_logo.webp`, like `src/app/[locale]/not-found.tsx`), the summary and an "Open the admin" link to `/admin`. Result region has `aria-live="polite"` and focus moves to the new heading after a change. Apply the `frontend-design` skill. Depends on T005, T006
- [X] T010 [US1] Add `.confirm-*` styles to `src/app/globals.css` for the details list (label/value rows with hairline separators like the emails), the full-width Confirm button below 560 px, and spacing; reuse `status-band`, `status-inner`, `btn` classes; square content, 2px buttons, visible `:focus-visible`, respect `prefers-reduced-motion`
- [X] T011 [US1] Run [quickstart.md](quickstart.md) scenarios 1 (open the link and also `curl` it: the booking stays "new"), 2 (confirm; both flows), 3 (375 px width), 11 (language switch keeps the token; Portuguese complete) and 12 (view source: noindex, no-referrer, generic title, no booking data in meta)

**Checkpoint**: Staff can review and confirm from the new page. This is the MVP.

## Phase 4: User Story 2 - Clear answers when the link cannot be used (Priority: P1)

**Goal**: Every state that is not "review" explains what happened and what to do next, in both languages.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 4 to 9.

- [X] T012 [US2] In `src/components/confirm-reservation.tsx` render the states `already_confirmed`, `invalid`, `not_found`, `cancelled`, `no_show`, `archived` and `error` with the titles and bodies from [contracts/confirmation-page.md](contracts/confirmation-page.md): show the summary only for states that have one, no Confirm button outside `review`, an "Open the admin" link where the contract says so, and a **Try again** button for `error` that repeats the request (the details stay on screen). The page from T008 passes these states through unchanged
- [X] T013 [US2] Run [quickstart.md](quickstart.md) scenarios 4 (already confirmed, including the second-tab case), 5 (tampered and expired token), 6 (deleted booking), 7 (cancelled, no-show and archived via the admin), 8 (double tap: one confirmation, no error) and 9 (database stopped, then Try again succeeds)

**Checkpoint**: Every state has a clear message in en and pt.

## Phase 5: User Story 3 - Links already sent keep working (Priority: P2)

**Goal**: Old-style API links lead to the new page and no longer change anything.

**Independent Test**: [quickstart.md](quickstart.md) scenarios 10 and 13.

- [X] T014 [P] [US3] Replace the `GET` handler in `src/app/api/reservations/confirm/route.ts` with a redirect-only handler: `307` to `/en/confirm/v1/{token}` (URL-encoded), and to `/en/confirm/v1/invalid` when the token is missing; remove the store and status-update imports. It MUST NOT change any booking
- [X] T015 [P] [US3] Same for `src/app/api/reservations-v2/confirm/route.ts`: `307` to `/en/confirm/v2/{token}` (or `/en/confirm/v2/invalid` without a token); no status update
- [X] T016 [US3] (new links verified on localhost; Telegram HTTPS button still to check live in T021) Run [quickstart.md](quickstart.md) scenario 10 (open both old-style URLs: new page appears, booking unchanged until Confirm) and scenario 13 (the Confirm button in a freshly generated staff email leads to the new page; Telegram on an HTTPS deployment)

**Checkpoint**: Links sent before this change are safe and useful.

## Phase 6: Polish & Cross-Cutting

- [X] T017 [P] In `src/app/robots.ts` add `/en/confirm` and `/pt/confirm` to `disallow` (alongside `/admin`) and check `/robots.txt`
- [X] T018 Audit the page with the `web-design-guidelines` skill (accessibility, focus, touch targets, contrast, mobile) and the `vercel-react-best-practices` skill (client component size, no unnecessary client JS, no waterfalls); fix real findings; ignore the Title Case rule (sentence case is the project's copy style)
- [X] T019 Run `npm run lint` and `npm run build`; fix issues in the files touched by T002-T017
- [X] T020 [P] Update docs: add a short "Confirmation page" note to `docs/design.md` (mascot used for "booking confirmed", states and tone) and update `specs/003-telegram-staff-alerts/contracts/reservations-v2-confirm.md` to say the endpoint now only redirects to the confirmation page (superseded by feature 005)
- [ ] T021 Owner check on the live site after deploy (the only place Telegram's HTTPS button works): tap **Confirm** from a real staff email and from Telegram for a v2 booking, confirm it on the page, then reopen the link ("already confirmed"); try an expired link if one is available; check on your phone
- [ ] T022 Commit on `005-confirmation-page`, push and open a pull request to `main`; no new environment variables are needed

## Dependencies & Execution Order

- Setup (T001) → Foundational (T002-T005) → US1 (T006-T011) → US2 (T012-T013) → US3 (T014-T016) → Polish (T017-T022).
- T002, T003 and T005 are parallel (different files); T004 needs T002 and T003.
- In US1, T006 and T007 are parallel; T008 needs T004 and T005; T009 needs T005 and T006; T010 pairs with T009 (same visual pass).
- US2 extends the component from US1 (same file as T009), so it follows US1. US3 touches different files and could run earlier, but its verification (T016) needs the page, so it stays after US1.
- T017 and T020 can run in parallel with T018.
- Do not deploy US1 without T014-T015: until the old routes only redirect, links sent earlier would still confirm silently when opened.

## Parallel Example

```text
Foundational:  T002 (reservation-store.ts)  ||  T003 (reservation-v2-store.ts)  ||  T005 (messages/*.json)
US1 start:     T006 (api route)             ||  T007 (reservation-confirmation.ts)
US3:           T014 (reservations/confirm)  ||  T015 (reservations-v2/confirm)
Polish:        T017 (robots.ts)             ||  T020 (docs)
```

## Implementation Strategy

1. Build the store functions, the flow rules and the messages, then the page and the Confirm action (MVP), and check it with both booking types.
2. Add every other state, then the redirect-only legacy routes.
3. Audit, lint, build, then commit, open the pull request, and check it once on the live site.

## Out of Scope (tracked separately)

- Emailing the guest when a booking is confirmed; an admin login or session on this page; changes to the alert email or Telegram wording; confirming from inside Telegram without opening a page.
