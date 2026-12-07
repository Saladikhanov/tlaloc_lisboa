# Tláloc Constitution

Tláloc is a single Next.js application serving a restaurant: a landing site, a QR menu,
an online reservation flow, and an admin back office. These principles reflect how the
codebase already works; new work must preserve them.

## Core Principles

### I. Bilingual by Default (en / pt)
Every guest-facing string lives in `messages/en.json` and `messages/pt.json` and is
rendered via `next-intl`. Public routes are locale-prefixed (`/en`, `/pt`). API errors
shown to guests and DB content (menu, message templates) carry both English and
Portuguese. A feature is not done until both locales are complete.

### II. Thin Routes, Logic in `src/lib`
API route handlers in `src/app/api/**` only authenticate, validate input, call a store or
service in `src/lib`, publish events, and shape the response. Database access goes
through `*-store.ts` modules using the shared Prisma client (`src/lib/prisma.ts`); pages
and components never query Prisma directly. Business rules (availability, rewards,
confirmation) live in dedicated `src/lib` modules.

### III. Admin Is Private and Server-Verified
Everything under `/admin` and `/api/admin/**` requires a valid signed session cookie,
verified server-side (`admin-request.ts` / `admin-auth.ts`). Public endpoints expose
only what guests need (e.g. availability, reservation creation). Secrets come from
environment variables and are never committed or logged; `.env.example` documents every
variable.

### IV. Reservations Must Never Be Lost
A valid reservation is persisted before any notification is attempted. Email (SMTP),
Telegram (Bot API) and WhatsApp (Twilio) are best-effort: a missing config, a channel
switched off in the admin, or a provider failure is reported as "skipped"/"failed" and must
not fail or roll back the booking. Availability is validated
server-side on submission; client-side checks are only a convenience.
Times are interpreted in `Europe/Lisbon`.

### V. Schema Changes via Migrations
All database changes go through Prisma migrations in `prisma/migrations`, kept
backward-compatible with the running production app where feasible. Dates and times are
stored as `YYYY-MM-DD` / `HH:mm` strings, matching existing models. There is a single
reservation flow; old links and stored records MUST keep working through redirects and
additive, idempotent data migrations, and a table that is no longer used is dropped only in a
later, separate change.

### VI. Mobile-First, Fast, SEO-Friendly
Guests mostly arrive via phone and QR code. Public pages must be responsive, accessible,
and light (Vercel Speed Insights is enabled). Landing and menu pages keep proper
metadata, `sitemap.ts`, and `robots.ts` coverage for both locales.

### VII. Intentional Design System
The product was redesigned in two features: the public site (`001-public-site-redesign`, done) and the admin
back office (`002-admin-redesign`). The old brown look is not a constraint. The palette, type and spacing are
defined once as design tokens in `src/app/globals.css` and documented in `docs/design.md`; pages and
components use tokens rather than ad-hoc values. The public site is light only. The admin has its own
semantic token set with a light and a dark theme (`--a-*`), kept in `src/app/admin/admin.css` so it is only
loaded on admin routes; staff can switch themes and the choice is remembered per device. While feature 002 is
in progress, admin screens that are not migrated yet keep their previous look as a self-contained dark panel.
The admin is a dense, calm work tool that reuses the shared palette but is not styled like a marketing page.
UI work uses the `frontend-design` skill and is planned before it is built. Accessibility (AA contrast in
every theme, keyboard focus, reduced motion, status never shown by color alone) is a baseline for all UI.

### VIII. Simplicity
Prefer the existing stack and patterns over new dependencies. No new library, service, or
abstraction without a stated need in the plan. Keep the project a single deployable app.

## Technology Constraints

- Next.js 16 (App Router), React 19, TypeScript (strict), `next-intl`, `framer-motion`.
- PostgreSQL (Supabase) via Prisma 7 + `@prisma/adapter-pg`.
- Notifications: Nodemailer (SMTP/Resend) for guest and staff emails, Telegram Bot API over
  `fetch` for staff alerts with a Confirm button, and Twilio WhatsApp. Staff channels
  (Telegram, email, in-app) are switched on or off in the admin Notifications tab; guest
  emails are not affected by those switches.
- Hosting: Vercel; non-canonical `*.vercel.app` hosts redirect to the canonical domain
  (see `middleware.ts`).
- Admin live updates use server-sent events (`/api/admin/reservations/stream`).

## Development Workflow & Quality Gates

- Work follows Spec Kit: `/speckit-specify` → `/speckit-clarify` → `/speckit-plan` →
  `/speckit-tasks` → `/speckit-implement`. Specs live in `specs/<NNN-feature>/`.
- The project has an automated unit test suite: Vitest, one file per module at
  `tests/unit/<module>.test.ts`. `npm test` runs all of it; `npm run test:changed` runs only the
  tests affected by uncommitted changes and is for quick feedback, not a replacement for
  `npm test`.
- Before merging: `npm run lint`, `npm test` and `npm run build` MUST pass.
- Non-trivial pure logic in `src/lib` (availability, validation, billing periods, status rules)
  MUST ship with tests in the same change. Tests run without a database, network or `.env`;
  store modules are mocked or left out of scope.
- Tests do not replace manual acceptance steps: each spec still defines them for UI and flows the
  unit tests do not cover.
- Commits use short, imperative messages (conventional prefixes like `feat:`/`chore:`
  are welcome).
- Plans must include a "Constitution Check" against the principles above.

## Governance

This constitution supersedes ad-hoc practice. Amendments are made via
`/speckit-constitution`, with a version bump and a note on what changed and why. Any
deviation from a principle must be justified in the relevant plan's complexity section.

**Version**: 1.5.0 | **Ratified**: 2026-10-31 | **Last Amended**: 2026-12-07
