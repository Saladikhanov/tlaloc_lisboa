# Research: Reservation confirmation page

## 1. Why the current link is unsafe and unhelpful
- `GET /api/reservations[-v2]/confirm?token=...` updates the booking and redirects to `/{locale}/reserve?confirm=success`. No page reads `confirm`, so staff see the plain form with no message, and any scanner or preview bot that loads the link confirms the booking.

## 2. Where the token lives
- **Decision**: path segment: `/{locale}/confirm/{kind}/{token}`.
- **Rationale**: `PublicNav` builds the other-language link from the pathname only and drops the query string, so `?token=` would be lost when staff switch language and the page would wrongly say "invalid link". Path segments survive. Tokens are `cuid.digits.hex`, all path-safe.
- **Alternatives**: change `PublicNav` to keep search params (needs `useSearchParams` and a Suspense boundary on every page that uses the nav); keep the token in the query and accept the bug.

## 3. How the page knows which table to read
- **Decision**: `kind` is `v1` or `v2` in the URL. The token still carries only the booking id (format unchanged, so old tokens stay valid).
- **Rationale**: ids are cuids in two separate tables; the link builder already knows which flow produced the booking. Old links keep their kind through their path (`/api/reservations/confirm` is v1, `/api/reservations-v2/confirm` is v2).

## 4. Making the confirm action safe
- **Decision**: the page only reads. The state change is `POST /api/reservation-confirmation` with `{ kind, token }`, which re-verifies the token and runs a conditional update: `updateMany({ where: { id, status: "new" [, archivedAt: null] }, data: { status: "confirmed" } })`. Reward codes are synced after a real change, like the existing status updates. The result state is derived by re-reading the row.
- **Rationale**: a conditional single-statement update is atomic, idempotent (second press changes nothing and returns "already confirmed"), and cannot overwrite a booking cancelled in the meantime.
- **Alternatives**: read then write (race with cancel); Server Actions (project does not use them; routes + client `fetch` is the established pattern, e.g. the reservation flow).

## 5. Privacy and indexing
- **Decision**: `generateMetadata` returns a generic title, `robots: { index: false, follow: false }`, `referrer: "no-referrer"`, and no `openGraph` data. `robots.ts` also disallows `/en/confirm` and `/pt/confirm`.
- **Rationale**: link-preview bots read metadata only, so booking details never appear in previews; no referrer stops the token leaking when staff tap a footer link (maps, WhatsApp).

## 6. Legacy links
- **Decision**: both `GET /api/reservations/confirm` and `GET /api/reservations-v2/confirm` redirect (307) to `/en/confirm/{v1|v2}/{token}`; a missing token goes to the page with a placeholder that renders the "invalid" state. They never mutate.
- **Rationale**: FR-007 and FR-001; also protects links that were already sent.

## 7. States
- review (new, not archived), confirmed (just now), already confirmed, invalid/expired (bad signature or older than 24 h), not found (valid token, booking deleted), cancelled, no-show, archived (v2 only), error (DB/network). Only review offers Confirm. Order of checks: token, found, archived, status.

## 8. UI pattern
- **Decision**: reuse `PublicNav`, `main#main-content.site-shell`, `btn btn-primary` and, for success, the `status-band` + mascot pattern from `not-found.tsx` (docs/design.md says the mascot is for "booking confirmed"). Review and error states use a quiet card-free layout: heading, one sentence, a definition list with hairline rows, the button.
- **Rationale**: stays inside the established design system; boldness is spent on the one success moment.

## 9. Copy
- Existing keys `confirmSuccess/Invalid/Error` are unused; a new `ConfirmPage` namespace covers all states in en and pt (see contract). Staff alerts link to `/en/...`.

## 10. Not doing
- No guest notification, no admin-login requirement, no change to alert wording or look.
