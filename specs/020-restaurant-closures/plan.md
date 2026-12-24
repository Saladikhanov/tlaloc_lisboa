# Implementation Plan: Restaurant closures

**Branch**: `020-restaurant-closures` | **Date**: 2026-12-24 | **Spec**: [spec.md](spec.md)

## Summary
A new `RestaurantClosure` record drives the public notice, open status, booking availability, the back office
and a Telegram webhook for closing single days. Decisions are in [research.md](research.md).

## Technical Context
**Language/Version**: TypeScript (strict), Next.js 16.1.6 App Router, React 19
**Primary Dependencies**: next-intl, Prisma 7; no new dependency
**Storage**: PostgreSQL, two new tables
**Testing**: Vitest, `tests/unit/<module>.test.ts`; manual steps in [quickstart.md](quickstart.md)
**Target Platform**: Vercel; phones first
**Project Type**: single web app
**Performance Goals**: public changes visible within 1 minute
**Constraints**: en and pt; Europe/Lisbon; existing public caching kept
**Scale/Scope**: a handful of closures a year, one restaurant

## Constitution Check
| Principle | Result |
|---|---|
| I Bilingual | Pass: all guest text in `messages/{en,pt}.json`; bot replies are staff-facing English |
| II Thin routes | Pass: rules, store and service in `src/lib` |
| III Admin private | Pass: admin routes check the session. The webhook is public, protected by secret and allowlist |
| IV Reservations never lost | Pass: nothing is cancelled; messages are best-effort; server-side availability |
| V Migrations | Pass: one additive migration, string dates |
| VI Mobile, fast, SEO | Pass: server-rendered notice, structured data updated |
| VII Design | Pass: tokens, `frontend-design`, contrast check, no color-only status |
| VIII Simplicity | Pass: no new library or service |

Re-checked after design: no violations.

## Project Structure

```text
prisma/schema.prisma + migrations/<ts>_restaurant_closures/
src/lib/
├── closure-rules.ts            # pure: states, overlap, next open day, grouping, validation
├── closure-store.ts            # Prisma access
├── closure-service.ts          # create/edit/delete/close today/reopen, revalidate, staff message
├── telegram-commands.ts        # pure: parse update, decide reply
├── telegram-bot.ts             # send, edit, answer callback
├── telegram-pending-store.ts
├── reservation-availability.ts # + closures
├── working-hours-open-now.ts   # + closed today
├── working-hours-schema.ts     # + specialOpeningHoursSpecification
└── notifications.ts            # + closure staff message
src/app/api/
├── closures/route.ts
├── admin/closures/{route.ts,[id]/route.ts,today/route.ts}
├── telegram/webhook/route.ts
└── reservations/route.ts       # "closed" code
src/app/[locale]/{page.tsx,reserve/page.tsx}, src/app/llms.txt/route.ts
src/components/
├── announcements.tsx  # general announcement area
├── closure-announcement.tsx    # plain and festive
├── home-open-status.tsx, reserve-flow.tsx
├── admin-closures.tsx          # list, copy (Opening hours tab)
├── admin-closure-dialog.tsx    # form and affected bookings (list and Calendar)
└── admin-calendar.tsx, admin-today.tsx, admin-back-office.tsx
messages/{en,pt}.json, scripts/telegram-webhook.mjs (webhook and command menu), .env.example, docs/design.md
tests/unit/{closure-rules,closure-service,telegram-commands,reservation-availability,working-hours-open-now}.test.ts
```

**Structure Decision**: extend the single app. New admin UI goes in new components, not into the 3,700-line back office file.

## Delivery order
1. Data, rules, availability, admin list and dialog, plain notice, status (stories 1 and 2). Usable alone.
2. Calendar, festive style, copy.
3. Telegram commands and day picker.

## Risks
- **019 overlap**: both change `prisma/schema.prisma`, `messages/*.json` and `.env.example`; whichever merges second resolves conflicts and checks migration order.
- **Live bot**: registering the production webhook is a manual step after deploy.

## Complexity Tracking
No violations.
