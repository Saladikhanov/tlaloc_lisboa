# Research: 008 single reservation flow

## Dropping vs keeping the legacy table
- **Decision**: keep the table and keep an unused `LegacyReservation` model mapped to it; drop later in its own feature.
- **Rationale**: spec forbids destroying production data; without a model Prisma would propose a drop in the next migration; keeping both makes the later drop deliberate.
- **Alternatives**: drop now (destructive, irreversible); remove the model but keep the table (drift, accidental drop later).

## Table rename
- **Decision**: no rename; map the new `Reservation` model onto the `ReservationV2` table.
- **Rationale**: a rename takes a lock and breaks the old code that is still running during a deploy; mapping is free.
- **Alternatives**: rename tables (risk and downtime for cosmetic gain).

## Copying legacy bookings
- **Decision**: one SQL migration, `INSERT ... SELECT ... ON CONFLICT (id) DO NOTHING`.
- **Rationale**: idempotent, reviewable, runs in the database in one statement, preserves ids so reward references stay valid.
- **Alternatives**: a TypeScript script (more code to trust); leaving them in the old table (reward counts and admin history would need the old store forever).

## Reward references
- **Decision**: keep the two version columns, stop reading and writing them.
- **Rationale**: 27 codes carry them; the ids now exist in the unified table, so id-only lookup works; no data change needed.
- **Alternatives**: rewrite the columns now (touches production rows for no benefit); drop them now (destructive).

## Old links
- **Decision**: declare redirects once in `next.config.ts`; confirm page takes the last path segment as the token.
- **Rationale**: no leftover handler files carrying version names; both link styles resolve; query token moved to the path with a `has` query match.
- **Alternatives**: keep the old route handlers (keeps version names in the tree).

## Rollout order and reward counts
- **Decision**: deploy code first, then copy.
- **Rationale**: copying first makes the old code count the 4 bookings twice (could create an extra reward); deploying first makes them briefly missing (could only lower a count, and only if a status change happens for those guests within minutes).
- **Alternatives**: maintenance pause (heavier than the risk warrants).

## Where "v1"/"v2" appear
- Reservation systems: models, stores, routes, admin UI, events, types, docs, scripts: removed.
- `admin-v2` CSS scope class: renamed to `admin-ui`.
- `-v2` favicon/icon filenames: asset cache-busting names, not reservation versions; left as they are.

## Which endpoints the clients actually call (checked in the code)
- The public form calls only `/api/reservations` and `/api/reservations/availability` (the plain ones), so the `-v2` booking and availability routes have no public caller and can go.
- The admin back office calls both `/api/reservations` and `/api/reservations-v2` for the list and chooses the admin route by version for status, edit and delete; after this feature it calls one set.
