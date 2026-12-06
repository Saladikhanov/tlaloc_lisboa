# Implementation Plan: Telegram alerts for staff

**Branch**: `003-telegram-staff-alerts` | **Date**: 2026-12-06 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/003-telegram-staff-alerts/spec.md`

## Summary

When a reservation request is created (v1 `/api/reservations` or v2 `/api/reservations-v2`), post one plain-text message to a staff Telegram group through the Bot API, with an inline **Confirm** URL button. The call is a single `fetch` (no new dependency) in `src/lib/notifications.ts`, runs alongside the existing email/WhatsApp sends, can never throw, has a short timeout, and logs a warning when skipped or failed.

Two supporting changes are needed because the Confirm button must work for both flows:
1. The existing confirm endpoint only understands v1 reservations. A twin v2 endpoint reuses the same signed, 24-hour token and flips status to `confirmed` via the existing `updateReservationV2Status`.
2. Telegram rejects non-HTTPS button URLs, so on a plain `http://localhost` base URL the button is omitted (logged), not the whole alert.

## Technical Context

**Language/Version**: TypeScript (strict), Node runtime on Next.js 16 App Router

**Primary Dependencies**: none new. Uses built-in `fetch` + `AbortSignal.timeout`; existing `nodemailer`/Twilio code untouched

**Storage**: N/A (alerts are not stored; no schema change)

**Testing**: no automated suite (constitution). Manual acceptance in [quickstart.md](quickstart.md); `npm run lint` and `npm run build` gate

**Target Platform**: Vercel serverless (Node) + local dev

**Project Type**: web application (single Next.js app)

**Performance Goals**: alert visible to staff within 10 s (SC-001); request-time overhead bounded by a 5 s send timeout

**Constraints**: never fail or roll back a booking (Constitution IV); secrets never logged (III); Telegram message limit 4096 chars; button URL must be HTTPS

**Scale/Scope**: one staff group, tens of reservations per day

## Constitution Check

| Principle | Result |
|---|---|
| I. Bilingual by default | Pass. Staff-only message, English like the existing staff email (guest-facing strings unaffected). Recorded in spec Assumptions. |
| II. Thin routes, logic in `src/lib` | Pass. Routes only add one call to the existing `Promise.all`; message building, send, logging live in `notifications.ts`. The v2 confirm route mirrors the thin v1 route. |
| III. Admin private / secrets | Pass. New env vars documented in `.env.example`; bot token and confirm token are never logged. The confirm link is the existing signed 24 h token. |
| IV. Reservations never lost | Pass. Send happens after the record is saved, never throws, has a timeout. |
| V. Schema via migrations | N/A. No schema change. |
| VI. Mobile-first / SEO | N/A. No UI. |
| VII. Design system | N/A. No UI. |
| VIII. Simplicity | Pass. No new library or service; `fetch` only. |
| Technology Constraints | **Amendment needed.** "Notifications: Nodemailer and Twilio WhatsApp" does not list Telegram. See Complexity Tracking. |

Post-design re-check: unchanged. The v2 confirm endpoint adds a public GET that mutates status, but it is identical in trust model to the existing v1 endpoint (HMAC-signed, expiring token).

## Project Structure

### Documentation (this feature)

```text
specs/003-telegram-staff-alerts/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── telegram-send-message.md
│   └── reservations-v2-confirm.md
└── tasks.md             # created by /speckit-tasks
```

### Source Code (repository root)

```text
src/
├── lib/
│   ├── notifications.ts            # + sendReservationTelegram, sendReservationV2Telegram, shared helper;
│   │                               #   NotificationStatus.channel gains "telegram"
│   └── reservation-confirmation.ts # + createReservationV2ConfirmUrl (same token, v2 path)
└── app/api/
    ├── reservations/route.ts       # + sendReservationTelegram in the notification Promise.all
    ├── reservations-v2/
    │   ├── route.ts                # + sendReservationV2Telegram in the notification Promise.all
    │   └── confirm/route.ts        # NEW: mirrors /api/reservations/confirm for v2
.env.example                        # + TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
.specify/memory/constitution.md     # amend Technology Constraints (via /speckit-constitution)
```

**Structure Decision**: Keep everything in the existing single Next.js app. Notification logic stays in `src/lib/notifications.ts` as the spec requires; no new module, because the helper is ~60 lines and shared by two thin wrappers.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Constitution "Technology Constraints" lists only Nodemailer and Twilio | Telegram is a third best-effort channel | Not a code deviation; the line must be amended (patch bump to 1.3.1) via `/speckit-constitution` so the document stays accurate |
| New v2 confirm endpoint | The only confirm endpoint updates v1 reservations; v2 (what the admin reads) has no confirm link, so the Confirm button would fail for v2 bookings | Reusing the v1 route with id sniffing would couple two tables behind one URL; a mirrored thin route is clearer and tiny |

## Known pre-existing issue (not in scope, flagged)

`sendReservationEmails`/`sendReservationV2Emails` throw on SMTP transport errors (only missing config returns "skipped"). They are awaited in `Promise.all`, so a real SMTP failure rejects the group and the route returns 500 *after* the reservation was saved, which contradicts Constitution IV. The Telegram functions will not have this flaw. A separate small fix (catch inside the email functions) is recommended but should be its own change.
