# Implementation Plan: Reservation confirmation page

**Branch**: `005-confirmation-page` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-confirmation-page/spec.md`

## Summary

Turn the Confirm link into a public-site page that shows the booking and a Confirm button, and only changes the booking when that button is pressed (a `POST`). The link is `/{locale}/confirm/{v1|v2}/{token}`: the token (same signed 24 h token as today) sits in the path so the existing language switch, which keeps the path but drops the query string, keeps working. The old API links (`GET /api/reservations/confirm`, `GET /api/reservations-v2/confirm`) stop changing anything and redirect to the new page, so links already sent keep working.

Business rules live in a new `src/lib/reservation-confirm-flow.ts` (state machine for the seven states, an atomic "confirm only if still new"). Routes and the page stay thin. No schema change, no new dependency.

## Technical Context

**Language/Version**: TypeScript (strict), Next.js 16 App Router, React 19, next-intl (en, pt)

**Primary Dependencies**: none new. Prisma via the existing `reservation-store.ts` and `reservation-v2-store.ts`

**Storage**: PostgreSQL, existing tables `Reservation` (v1) and `ReservationV2`; no migration

**Testing**: no automated suite (constitution). Manual acceptance in [quickstart.md](quickstart.md); `npm run lint` and `npm run build`

**Target Platform**: Vercel serverless; mobile-first browsers (staff on phones)

**Project Type**: web application (single Next.js app)

**Performance Goals**: result shown within 2 s of pressing Confirm (SC-006); page is dynamic (reads a path token), no caching

**Constraints**: opening the link must never mutate; `noindex`, no referrer leak, no details in link-preview metadata; both languages complete; public design system

**Scale/Scope**: a few confirmations a day; one page, one POST route, four small store functions

## Constitution Check

| Principle | Result |
|---|---|
| I. Bilingual by default | Pass. New `ConfirmPage` namespace in `messages/en.json` and `messages/pt.json`, all seven states in both. Alert links open `/en/...`; the language switch gives `/pt/...`. |
| II. Thin routes, logic in `src/lib` | Pass. State machine and atomic confirm in `src/lib/reservation-confirm-flow.ts`; DB access only through `*-store.ts`; the page and the route call it. |
| III. Admin private / secrets | Pass. No admin session required by design (the signed token is the credential, as today); details are shown only for a valid unexpired token; token never logged; `referrer: no-referrer` stops the token leaking through links on the page. |
| IV. Reservations never lost | Pass. Confirm is a conditional single-row update (`status = new`), idempotent, and can never overwrite a cancel; errors are reported without changing data. |
| V. Schema via migrations | N/A. No schema change. |
| VI. Mobile-first, fast, SEO-friendly | Pass. Mobile-first layout; page is `noindex` and excluded in `robots.ts`. |
| VII. Intentional design system | Pass. Public site tokens, `status-band` pattern with the mascot for "booking confirmed" (docs/design.md), square content, 2 px buttons, sentence case. Checked with the `frontend-design`, `web-design-guidelines` and `vercel-react-best-practices` skills at implementation. |
| VIII. Simplicity | Pass. No new library, service or schema. |
| Technology Constraints | Pass. |

Post-design re-check: unchanged.

## Design (summary)

- **URL**: `{APP_BASE_URL}/en/confirm/v1/{token}` (legacy bookings) or `/v2/{token}` (new-shape and v2 bookings). Built by the existing link builders, so email and Telegram pick it up with no template change.
- **Page** (server component): verifies the token, loads the booking, decides the state, renders. Generic `<title>` and no `og:` data (link previews and bots see nothing private), `robots: noindex`, `referrer: no-referrer`.
- **Review state**: heading, one line ("Nothing changes until you press the button"), details list (name, date, time, guests, phone with `tel:` link, notes), full-width Confirm button on phones.
- **Confirmed state**: the `status-band` look with the mascot, "Reservation confirmed", the summary, a link to the admin.
- **Other states**: plain heading and one sentence saying what happened and what to do; Try again for errors; a link to the admin where it helps; no Confirm button except in review.
- **Confirm action**: client component posts `{ kind, token }` to `POST /api/reservation-confirmation`, button disabled while pending (double-tap), result replaces the view without a reload; errors keep the details and show Try again.
- **Old links**: both legacy `GET` routes redirect (307) to the new page and change nothing.
- Copy, states and responses: [contracts/confirmation-page.md](contracts/confirmation-page.md) and [contracts/confirmation-api.md](contracts/confirmation-api.md).

## Project Structure

### Documentation (this feature)

```text
specs/005-confirmation-page/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── confirmation-page.md
│   └── confirmation-api.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── reservation-confirmation.ts      # link builders now return /en/confirm/{v1|v2}/{token}
│   ├── reservation-confirm-flow.ts      # NEW: loadConfirmation, confirmReservation (state machine)
│   ├── reservation-store.ts             # + getReservationById, confirmReservationIfNew
│   └── reservation-v2-store.ts          # + getReservationV2ById, confirmReservationV2IfNew
├── app/
│   ├── [locale]/confirm/[kind]/[token]/page.tsx   # NEW: public page (noindex, no-referrer)
│   ├── api/reservation-confirmation/route.ts      # NEW: POST { kind, token } -> state
│   ├── api/reservations/confirm/route.ts          # GET: redirect only (legacy links)
│   ├── api/reservations-v2/confirm/route.ts       # GET: redirect only (legacy links)
│   ├── robots.ts                                  # disallow /en/confirm and /pt/confirm
│   └── globals.css                                # small .confirm-* styles
└── components/
    └── confirm-reservation.tsx                    # NEW: client view (button, pending, retry)
messages/en.json, messages/pt.json                 # + ConfirmPage namespace; drop 3 unused keys
```

**Structure Decision**: Single Next.js app; follow the project's existing pattern (page + client component + API route + `src/lib` rules + `*-store.ts`), not Server Actions, which the project does not use.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| None | | |

## Notes

- **Depends on** features 003 and 004 for the v2 confirm link and the email/Telegram buttons (003 is merged; 004 is in PR #9). This feature changes where those links lead; the alert templates need no edit.
- The three unused keys `ReservePage.confirmSuccess/confirmInvalid/confirmError` (no code reads them today) are replaced by the new namespace.
