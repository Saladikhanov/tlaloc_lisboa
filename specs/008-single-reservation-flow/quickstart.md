# Quickstart: validating 008

Prereqs: dev server on the throwaway database (`tlaloc-dev-pg`). Prisma commands MUST pass `DATABASE_URL` and `DIRECT_URL` from `.env.local` and the datasource line must read `127.0.0.1:54329 / tlaloc_dev`. Seed 3 fake legacy rows into the local `"Reservation"` table (two with occasion and notes, one with neither) and 2 reward codes pointing at them before starting.

1. **Copy**: apply the copy migration locally -> 3 new rows in the single table with the same ids, merged names and notes; run it again -> still 3 (no duplicates); the legacy table is unchanged.
2. **Verify script**: `node scripts/verify-reservation-copy.mjs` (read-only) -> counts match, every legacy id resolves, reward references resolve, reward totals by status unchanged.
3. **Booking flow**: book on `/en/reserve` and `/pt/reserve`; availability works; staff alert (Telegram/email/in-app per the notification settings) and guest "received" email; legacy-shape POST -> `400`.
4. **Confirm**: new link `/en/confirm/<token>` -> page; press Confirm -> success, guest confirmed email once; old `/en/confirm/v1/<token>`, `/en/confirm/v2/<token>`, `/api/reservations/confirm?token=`, `/api/reservations-v2/confirm?token=` all land on the page; a legacy (copied) booking opens too.
5. **Old reserve address**: `/en/reserve-v2` and `/pt/reserve-v2` -> `/reserve`.
6. **Admin walkthrough** (light and dark): Today, Reservations (copied legacy rows listed as history), Calendar, Metrics, Rewards (lookup and redeem a code tied to a copied booking), Hours, Notifications; status changes, archive, manual new reservation; realtime alert for a new booking (no version in the alert).
7. **Rewards**: with seeded data, a returning guest's confirmed count is the same before and after; confirming a booking does not create or cancel unexpected codes.
8. **Search**: `grep -rniE "v1|v2|reservation-v2|reservations-v2|ReservationV2"` over `src`, `scripts`, `docs`, `CLAUDE.md`, `.specify/memory` -> only the planned exceptions (redirect table, the legacy model/table name, favicon `-v2` assets, specs history).
9. `npm run lint` and `npm run build` pass.
