# Implementation Plan: Single reservation flow

**Branch**: `008-single-reservation-flow` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

## Summary

Remove the unused first reservation system and the "v2" naming so the code, routes, admin and docs talk about one thing: reservations. The four legacy bookings are copied (same ids) into the current reservations table by an idempotent SQL migration so history and the 27 reward codes stay valid. The legacy table is kept, untouched and unused, so nothing is destroyed. Old links keep working through redirects declared in one place. Guest-visible behaviour and design do not change.

## Technical Context

**Language/Version**: TypeScript (strict), Next.js 16 App Router, React 19
**Primary Dependencies**: existing only (Prisma 7, next-intl, Nodemailer). No new packages.
**Storage**: PostgreSQL. One additive data migration (copy of 4 rows). No table is renamed or dropped.
**Testing**: no test runner (constitution); manual acceptance in `quickstart.md`, a read-only verification script, lint, build
**Target Platform**: Vercel + local dev
**Project Type**: single Next.js web app
**Performance Goals**: unchanged
**Constraints**: production is live: no destructive change; rollout order matters for reward counts (see Rollout); old links must keep working
**Scale/Scope**: ~35 source files touched, 4 rows copied, 297 live rows unchanged

## Constitution Check

| Principle | Status |
|-----------|--------|
| I. Bilingual | Pass. No guest text changes. |
| II. Thin routes | Pass. Routes stay thin; the single store module holds the logic. |
| III. Admin private | Pass. Admin routes keep the session check; they only change address and shape. |
| IV. Never lose reservations | Pass. Booking save-then-notify path is unchanged. |
| V. Migrations / "v1 and v2 coexist" | Changes. Schema change is additive (data copy). The sentence "Reservation v1 and v2 coexist" becomes obsolete and is amended (minor bump, 1.4.0) by this feature. |
| VI. Mobile-first | Pass. No UI change. |
| VII. Design system | Pass. No visual change; the admin CSS scope class is renamed mechanically and checked on screenshots. |
| VIII. Simplicity | Pass. Removes a whole parallel code path. |

Post-design re-check: only the planned Principle V amendment; no unjustified violations.

## Project Structure

### Documentation (this feature)

```text
specs/008-single-reservation-flow/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/routes-and-redirects.md
└── tasks.md   (next: /speckit-tasks)
```

### Source Code (what changes)

```text
prisma/schema.prisma                         # ReservationV2 -> Reservation (@@map "ReservationV2"); old model -> LegacyReservation (@@map "Reservation", unused)
prisma/migrations/<ts>_copy_legacy_reservations/migration.sql   # idempotent INSERT ... ON CONFLICT DO NOTHING
scripts/verify-reservation-copy.mjs          # NEW: read-only counts + reward-link resolution check

src/lib/reservation-v2-store.ts   -> src/lib/reservation-store.ts   # becomes THE store (old store deleted)
src/lib/reservation-v2-availability.ts / reservation-request-*.ts   # merged into one availability/request module
src/lib/reward-store.ts          # one identity source; no version arg/field
src/lib/reservation-confirm-flow.ts, reservation-confirmation.ts, reservation-guest-confirmation.ts, notifications.ts, admin-events.ts, types.ts, prisma.ts
src/app/api/reservations/route.ts (+ availability)   # single booking endpoint, legacy shape rejected
src/app/api/admin/reservations/**                    # one admin route set (replaces the -v2 set and the legacy set)
src/app/api/reservation-confirmation/route.ts        # body { token } (kind ignored if sent)
src/app/[locale]/confirm/[...parts]/page.tsx         # /confirm/<token> and old /confirm/v1|v2/<token>
src/app/[locale]/reserve-v2/                         # deleted (redirect lives in next.config)
next.config.ts                                       # redirects() for every old address
src/components/admin-back-office.tsx, admin-reservation-card.tsx, admin-alert.tsx, ...   # no version branches
src/app/admin/admin.css + components                 # class scope admin-v2 -> admin-ui (mechanical)
docs/design.md, CLAUDE.md, scripts/preview-emails.mjs, .specify/memory/constitution.md
```

**Structure Decision**: single project. The v2 store is promoted to be the only store (renamed, not rewritten), so behaviour is preserved; the v1 code is deleted.

## Key Design Decisions

1. **Keep the legacy table, keep it in the schema.** The old model is kept as `LegacyReservation` mapped to the existing `Reservation` table and is used by no code. Removing it from the schema would make a future `prisma migrate dev` propose dropping the table; keeping it makes the later drop an explicit, separate migration.
2. **No table rename.** The new `Reservation` model maps to the existing `ReservationV2` table, so no DDL runs on the live table and the old and new code can both run during a deploy.
3. **Copy by SQL, idempotent.** `INSERT ... SELECT ... ON CONFLICT (id) DO NOTHING`; name = trimmed first + last, notes = occasion and notes joined with " / " (blank if both empty), `isTest` false, `archivedAt` and `guestConfirmationEmailSentAt` null, `updatedAt` = `createdAt`, other fields as is. Safe to rerun; no row is changed or removed.
4. **Reward links.** Reward codes reference reservations by id; the 4 legacy ids now also exist in the unified table, so lookups by id alone work. The `originReservationVersion` / `usedByReservationVersion` columns stay (nullable, unread, unwritten); dropping them is part of the later cleanup.
5. **One redirect table.** Old addresses are declared in `next.config.ts` `redirects()`: `/:locale/reserve-v2`, `/:locale/confirm/v1|v2/:token`, `/api/reservations(-v2)/confirm?token=` (token moved from query to path), 307 like today. Handlers and the `reserve-v2` page are deleted.
6. **Confirm page accepts both forms.** A catch-all route uses the last path segment as the token, so `/confirm/<token>` (new links) and any old form resolve; new links are generated as `/en/confirm/<token>`. `/api/reservation-confirmation` takes `{ token }` and ignores a legacy `kind`, so a page opened before the deploy still works.
7. **Public booking endpoint.** `/api/reservations` keeps the current form's shape; the legacy first/last-name shape is rejected with `400`. `/api/reservations/availability` is the single availability endpoint; the `-v2` copies are removed (the form already calls the plain ones; verified in research).
8. **Rewards unchanged.** The reward cluster logic reads one table; because the 4 copied rows carry the same phone, email, status and ids, counts match; `scripts/verify-reservation-copy.mjs` proves it (read-only).
9. **`admin-v2` CSS scope** is renamed to `admin-ui` (a mechanical rename across the stylesheet and components) and checked in both admin themes. Favicon and icon files named `-v2` are asset cache-busters, not reservations, and are left alone.
10. **Constitution** Principle V amended to a single flow; minor bump 1.3.1 -> 1.4.0 (guidance materially changed).

## Rollout (production)

1. Merge and deploy the code (no schema DDL involved).
2. Immediately afterwards run the copy migration against production (owner approves, explicit variables, datasource line checked) and the verify script.
3. Snapshot reward code totals (active/used/cancelled) before step 1 and compare after step 2.
4. The gap between 1 and 2 is minutes; during it the legacy bookings are not counted for rewards. Avoid changing reservation statuses during that window. (Copying first would double-count them in the old code, which is worse: it could issue an extra code.)
5. The legacy table is dropped in a future feature, after a safe period.

## Risks

- A missed reference to the old store or `reservation.firstName`-style fields: caught by type checking and lint after the old model is removed from use.
- Admin back-office file is very large; the removal of version branches is done in small, reviewed steps with the admin walkthrough in the quickstart.
- Reward counts: guarded by the verify script and the snapshot comparison.
