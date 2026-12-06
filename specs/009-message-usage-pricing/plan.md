# Implementation Plan: Message usage and pricing

**Branch**: `009-message-usage-pricing` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/009-message-usage-pricing/spec.md`

## Summary

Record one small usage row for every message that is actually sent (email, Telegram, WhatsApp), keep the price in force with each row, and add an admin **Usage** tab that shows a billing period's counts, costs and total to invoice (base fee + messages). Every admin sees it; only a new **developer** role can edit prices, the base fee and the billing day (default the 22nd). The role is carried in the signed admin session and enforced on the server. Recording is best effort and sits next to the existing send calls; the send logic, texts and switches do not change. Totals are computed from rows on request (no stored summaries).

## Technical Context

**Language/Version**: TypeScript (strict), Next.js 16 App Router, React 19

**Primary Dependencies**: existing only (Prisma 7 + adapter-pg, Nodemailer, next-intl not used: admin is English). No new package.

**Storage**: PostgreSQL via Prisma; two new tables and one new column, all additive (`MessageUsage`, `MessagePricing`, `AdminUser.role`; later additions (including a scheduled fee change and a developer-only setup balance): `MessageInvoice`, `MessagePricing` columns for billing start, charge switch, base fee items and a scheduled fee change)

**Testing**: no test runner in the project; manual acceptance steps in [quickstart.md](quickstart.md) with the throwaway local database

**Target Platform**: Vercel (serverless) + Supabase Postgres

**Project Type**: single web application (admin back office + API routes)

**Performance Goals**: recording adds one small insert per sent message; summary for a period reads a few hundred rows at most (grouped in the database), well under a second

**Constraints**: recording must never fail or noticeably delay a booking, confirmation or alert; no guest data in usage rows; billing periods cut at midnight Europe/Lisbon on the billing day; existing sessions and accounts keep working; exact money math (integers, no floats)

**Scale/Scope**: one restaurant; tens to low hundreds of messages a month; 12-24 months of history

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design: still passes.*

| Principle | Check | Result |
|-----------|-------|--------|
| I. Bilingual | Admin screens are English only (stated in the spec); no guest-facing string is added or changed | Pass |
| II. Thin routes, logic in `src/lib` | New `message-usage-store.ts` holds recording, pricing and the period summary; routes only authenticate, validate and respond | Pass |
| III. Admin private | New routes live under `/api/admin/**`; reads use `isAdminRequestAuthenticated`, price/fee/billing-day writes use a new server-side developer check on the signed session. Developer credentials come from env vars, never committed; `.env.example` documents them | Pass |
| IV. Reservations never lost | Recording is wrapped so any failure is logged and ignored; it runs after the send result is known and never changes the returned status | Pass |
| V. Migrations | Additive migration: two new tables and a nullable-safe column with default on `AdminUser`; safe with the running app. Production apply only with owner approval | Pass |
| VI. Mobile/SEO | No public page touched | Pass |
| VII. Design system | New tab uses `--a-*` admin tokens and existing admin classes; `frontend-design` for layout; `web-design-guidelines` and `vercel-react-best-practices` audits after | Pass |
| VIII. Simplicity | No new library or service; summaries computed on read | Pass |

## Project Structure

### Documentation (this feature)

```text
specs/009-message-usage-pricing/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── admin-usage-api.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                       # + MessageUsage, MessagePricing, AdminUser.role
└── migrations/<timestamp>_message_usage/migration.sql

src/lib/
├── message-usage-store.ts              # recordMessageUsage, pricing get/save, period summary (new)
├── message-usage-period.ts             # billing-period bounds/labels from the billing day (new, pure)
├── admin-auth.ts                       # session carries the role; getAdminSessionRole
├── admin-request.ts                    # + isDeveloperRequest
├── admin-user-store.ts                 # role on login result; ensureDeveloperAdmin from env
└── notifications.ts                    # call recordMessageUsage after each successful send

src/app/api/admin/login/route.ts        # puts the role in the session
src/app/api/admin/session/route.ts      # also returns the role
src/app/api/admin/message-usage/
├── route.ts                            # GET ?period=... -> summary + pricing + periods + role; DELETE (developer, confirm) -> reset usage
└── pricing/route.ts                    # PUT (developer only) -> save base fee, billing day, unit prices

src/components/
├── admin-shell.tsx                     # + "usage" tab
├── admin-back-office.tsx               # render the tab
└── admin-message-usage.tsx             # Usage tab UI (new)

src/app/admin/admin.css                 # .admin-usage* styles
```

**Structure Decision**: keep the single Next.js app. Usage logic lives in two small `src/lib` modules (store + pure period helpers) so the routes stay thin and the period maths is isolated and easy to check by hand.

## Complexity Tracking

No constitution violations; nothing to justify.
