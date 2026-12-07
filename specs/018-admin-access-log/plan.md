# Implementation Plan: Admin access log, usage insights and health alerts

**Branch**: `018-admin-access-log` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/018-admin-access-log/spec.md`

## Summary

Record every back-office sign-in (success, failed, sign-out), each session, and each area (tab) visit, and give the master admin (developer role) a new "Access log" tab with a usage overview, a sign-ins list, a sessions list and a per-session trail. Location comes from Vercel's free request headers, device from a small in-house user-agent parser, so no new dependency and no data leaves the app. Alerts go to the master admin through a separate Telegram bot (own token and chat id, never the staff bot). The same bot reports health problems (failed reservations, unexpected server errors, failing notification channels), grouped to avoid floods, with a Health view in the tab. A session id is added to the signed admin cookie so visits can be tied to a session. Logging is best-effort and never blocks sign-in or navigation.

## Technical Context

**Language/Version**: TypeScript (strict), Next.js 16 App Router, React 19

**Primary Dependencies**: none new (Prisma 7, existing `node:crypto` signing)

**Storage**: PostgreSQL via Prisma; three new tables via one additive migration

**Testing**: Vitest, `tests/unit/<module>.test.ts`, no database or network

**Target Platform**: Vercel (location headers `x-vercel-ip-*`); local dev shows "Unknown"

**Project Type**: Web application (single Next.js app)

**Performance Goals**: logging adds no perceptible delay; writes are fire-and-forget after the response where possible

**Constraints**: logging errors never fail sign-in or navigation; 12-month retention; master-only reads verified server-side

**Scale/Scope**: a handful of staff accounts; low thousands of rows per year

## Constitution Check

| Principle | Status |
|---|---|
| I. Bilingual | Deviation, justified and confirmed by the owner: the admin back office is English-only today (no `next-intl` in admin components), so the new tab is English only (FR-015). |
| II. Thin routes, logic in `src/lib` | Pass: routes authenticate and call `admin-access-store.ts`; parsing and summaries are pure modules. |
| III. Admin private, server-verified | Pass: every new route checks the signed cookie; reads additionally require the developer role. |
| IV. Reservations never lost | Pass: logging is best-effort, errors are swallowed and logged to console. |
| V. Migrations | Pass: one additive migration, no changes to existing tables. |
| VI. Mobile-first | Pass: the tab is responsive; public pages untouched. |
| VII. Design system | Pass: uses `--a-*` tokens, light and dark, accessible; the `frontend-design` skill is used when building the UI. |
| VIII. Simplicity | Pass: no new library; UA parsing is a small function; no cron, retention runs on login. |

## Project Structure

```text
specs/018-admin-access-log/
├── plan.md, research.md, data-model.md, quickstart.md
├── contracts/api.md
└── tasks.md   (next: /speckit-tasks)

prisma/
├── schema.prisma                       # + AdminSession, AdminAccessEvent, AdminAreaVisit
└── migrations/<ts>_admin_access_log/

instrumentation.ts                      # NEW (project root or src): onRequestError hook reports unexpected server errors

src/lib/
├── admin-auth.ts                       # cookie carries a session id (old tokens still valid)
├── request-context.ts                  # NEW pure: geo from Vercel headers, UA parser
├── admin-access-store.ts               # NEW DB: record events, sessions, visits, queries, prune
├── health-report.ts                    # NEW: reportProblem(kind, place, message) with grouping and throttle
├── master-alert.ts                     # NEW: send Telegram message via the master bot (best-effort)
├── admin-access-summary.ts             # NEW pure: usage rollups, active/idle/expired status
└── admin-request.ts                    # + getAdminRequestSession()

src/app/api/admin/
├── login/route.ts                      # record success/failed, create session
├── logout/route.ts                     # end session, record sign-out
├── activity/route.ts                   # NEW POST: area visit + heartbeat (any signed-in admin)
└── access-log/
    ├── overview/route.ts               # NEW GET (developer only)
    ├── events/route.ts                 # NEW GET (+ CSV via ?format=csv)
    └── sessions/route.ts               # NEW GET list; sessions/[id] trail
    ├── people/[username]/route.ts      # NEW GET per-account trail
    └── health/route.ts                 # NEW GET problems; POST resolve

src/components/
├── admin-access-log.tsx                # NEW tab: Overview / Sign-ins / Sessions
├── admin-back-office.tsx               # + "access" tab id, activity beacon
└── admin-shell.tsx                     # + "Access log" nav item, developer only

tests/unit/
├── request-context.test.ts
├── health-report.test.ts             # grouping, throttle, redaction
├── master-alert.test.ts              # message text and skipped-when-unconfigured
├── admin-access-summary.test.ts
└── admin-auth-session.test.ts
```

**Structure Decision**: single app; follows the existing `*-store.ts` plus pure-module split.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Admin text English-only (principle I) | Whole admin is English today | Translating only this tab would be inconsistent; admin i18n is its own feature |
