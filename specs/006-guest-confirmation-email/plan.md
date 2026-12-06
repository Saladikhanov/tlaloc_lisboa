# Implementation Plan: Optional guest email and automatic confirmation email

**Branch**: `006-guest-confirmation-email` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

## Summary

Keep the guest email optional on the public reservation form but validate it when given (client and server, en/pt messages), show staff a "No email, contact by phone" note when there is none, and automatically send the guest a branded "Reservation confirmed" email the first time a reservation becomes confirmed, from either the staff confirmation page or the admin status change. "Once per reservation" is enforced by an atomic claim on a new nullable timestamp column, so double-taps, reopened links, concurrent confirms and confirmed -> new -> confirmed toggles never resend. Sending is best-effort and runs after the response (`after()`), so it never delays or fails a confirmation.

## Technical Context

**Language/Version**: TypeScript (strict), Next.js 16 App Router, React 19
**Primary Dependencies**: existing only: Nodemailer (Resend SMTP), next-intl, Prisma 7. No new packages.
**Storage**: PostgreSQL; one additive nullable column on `ReservationV2` (`guestConfirmationEmailSentAt`)
**Testing**: no test runner (constitution); manual acceptance in `quickstart.md`, plus a render script like `scripts/preview-emails.mjs`
**Target Platform**: Vercel (serverless) + local dev
**Project Type**: single Next.js web app
**Performance Goals**: confirm response unchanged (send runs in `after()`); email delivered within 1 minute
**Constraints**: best-effort mail (Constitution IV); never log secrets or the full guest address; email-client-safe HTML (table layout, inline styles) as in feature 004
**Scale/Scope**: tens of bookings per day

## Constitution Check

| Principle | Status |
|-----------|--------|
| I. Bilingual | Pass. New form error, success copy and the no-email note in en/pt; the email is built per booking locale. |
| II. Thin routes | Pass. Routes call a `src/lib` function; the claim/send logic lives in a lib module, DB access in the v2 store. |
| III. Admin private | Pass. Admin status route keeps its auth check; the public confirm flow keeps the signed-token model. |
| IV. Never lose reservations | Pass. Booking and confirmation are saved first; the email runs afterwards and failures are only logged. |
| V. Migrations | Pass. Additive nullable column, backward-compatible. v1 untouched. |
| VI. Mobile-first | Pass. No new field; email HTML responsive at 375px. |
| VII. Design system | Pass. Form field reuses existing input styles; email reuses feature 004 palette. |
| VIII. Simplicity | Pass. No new dependency or service; reuses SMTP setup and templates. |

Technology Constraints still omit Telegram (tracked separately); nothing new here needs an amendment.

Post-design re-check: no violations. Complexity Tracking not needed.

## Project Structure

### Documentation (this feature)

```text
specs/006-guest-confirmation-email/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── reservation-email-contract.md
└── tasks.md   (next: /speckit-tasks)
```

### Source Code

```text
prisma/schema.prisma                          # + guestConfirmationEmailSentAt on ReservationV2
prisma/migrations/<ts>_add_guest_confirmation_sent/migration.sql
src/lib/email-validation.ts                   # NEW: isValidEmail (shared by client + server)
src/lib/email-templates.ts                    # + buildGuestConfirmedEmail
src/lib/notifications.ts                      # + guest-only delivery helper
src/lib/reservation-v2-store.ts               # validate email when given; claim/release helpers
src/lib/reservation-guest-confirmation.ts     # NEW: notifyGuestConfirmed(id), never throws
src/lib/reservation-confirm-flow.ts           # v2 confirm -> schedule notifyGuestConfirmed
src/app/api/reservation-confirmation/route.ts # run it via after()
src/app/api/reservations/route.ts             # server email validation (new-shape branch)
src/app/api/admin/reservations-v2/[id]/status/route.ts  # schedule on status=confirmed
src/components/reserve-flow.tsx               # validate email when given, error, success copy
src/components/confirm-reservation.tsx        # no-email note
src/components/admin-reservation-card.tsx     # no-email note
src/lib/reservation-confirm-flow.ts           # summary carries hasEmail (not the address)
scripts/preview-emails.mjs                    # + confirmed variants (en/pt, light/dark)
docs/design.md, .env.example                  # note only if changed
```

**Structure Decision**: single project, extend existing modules. One new small lib module for the orchestration (claim, load, send, release), keeping routes thin.

## Key Design Decisions

1. **Send-once via atomic claim.** `updateMany({ where: { id, status: confirmed, archivedAt: null, email not null, guestConfirmationEmailSentAt: null }, data: { guestConfirmationEmailSentAt: now } })`. Only the caller that gets count 1 sends. This also covers the admin path, whose status update is unconditional and could otherwise resend after confirmed -> new -> confirmed.
2. **Release on failure.** If sending is skipped (SMTP missing) or fails, the claim is cleared so a later confirmation can retry. Success keeps the timestamp.
3. **Non-blocking.** Both routes schedule `notifyGuestConfirmed(id)` with `after()`; the staff page and admin UI get their normal response immediately.
4. **Trigger points.** Public confirm page (when the conditional update changed a row) and admin status route (when the new status is `confirmed`). The claim makes calling it in both safe. Only v2.
5. **Validation.** Shared `isValidEmail` (trimmed, single `@`, dot in domain, length cap 254), applied only when an email is present. Server returns a localized error with `code: "invalid_email"`; the form also maps it to the field.
6. **Staff visibility.** The confirm-page summary gets a `hasEmail` flag (the address itself is not sent to the browser) and both the confirm page and admin card show a localized "No email, contact by phone" note when it is false.
7. **Nudge.** The email label/hint explains the benefit ("Email, to get your confirmation instantly" / pt equivalent) while staying clearly optional; no extra field or step.
8. **Channel-agnostic naming.** The orchestrator stays small and separate from the email transport so a WhatsApp channel and usage counters (next feature) can be added later; nothing for them is built now.
