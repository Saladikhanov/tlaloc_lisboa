# Implementation Plan: Admin notification center

**Branch**: `007-admin-notification-center` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

## Summary

Add a "Notifications" tab to the admin where staff switch staff-facing new-reservation alerts on or off per channel (Telegram, email, in-app), see whether each channel is configured, set which email address(es) receive the staff alert emails, and send a test. Settings live in one small PostgreSQL table, keyed by event and channel, so every staff member and device shares them. The server reads them when a booking arrives and skips disabled staff channels (guest emails and the saved booking are unaffected). Open admin pages read the current in-app options at alert time, so changes take effect on the next booking. With no saved rows, every channel behaves as it does today.

## Technical Context

**Language/Version**: TypeScript (strict), Next.js 16 App Router, React 19
**Primary Dependencies**: existing only (Prisma 7, Nodemailer, fetch for Telegram). No new packages.
**Storage**: PostgreSQL; new table `NotificationPreference` (one row per event + channel)
**Testing**: no test runner (constitution); manual acceptance in `quickstart.md`, lint, build
**Target Platform**: Vercel (serverless) + local dev
**Project Type**: single Next.js web app (admin back office + API routes)
**Performance Goals**: one tiny indexed read per booking; settings page loads in one request
**Constraints**: best-effort alerts (Constitution IV); secrets never returned to the browser; admin session on every endpoint (III)
**Scale/Scope**: 1 event x 3 channels = 3 rows

## Constitution Check

| Principle | Status |
|-----------|--------|
| I. Bilingual | N/A for admin copy (admin is English by design); no guest-facing strings change. |
| II. Thin routes | Pass. Routes authenticate, validate and call `src/lib` (settings store + status/test helpers). |
| III. Admin private | Pass. All three endpoints check the admin session; status reports only "configured yes/no" and missing parts, never values. |
| IV. Never lose reservations | Pass. Settings are read after the booking is saved; a settings read failure falls back to "enabled" (today's behaviour); alerts stay best-effort. |
| V. Migrations | Pass. New table only, additive, backward-compatible. v1 untouched. |
| VI. Mobile-first | Pass. The page is a simple stack of channel cards that works on phones. |
| VII. Design system | Pass. Uses admin `--a-*` tokens, light and dark themes, text plus colour for status; `frontend-design` for the page. |
| VIII. Simplicity | Pass. One table, one component, no new dependency. In-app settings reuse the existing alert code. |

Post-design re-check: no violations. Complexity Tracking not needed.

## Project Structure

### Documentation (this feature)

```text
specs/007-admin-notification-center/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/notification-settings-api.md
└── tasks.md   (next: /speckit-tasks)
```

### Source Code

```text
prisma/schema.prisma                                   # + NotificationPreference
prisma/migrations/<ts>_add_notification_preferences/   # new table only
src/lib/notification-settings-store.ts                 # NEW: defaults, get/save, isStaffChannelEnabled
src/lib/notification-status.ts                         # NEW: configured/missing per channel, effective recipients, test senders
src/lib/email-validation.ts                            # reused for recipient validation
src/lib/notifications.ts                               # gate staff Telegram + staff email; guest email unchanged
src/app/api/admin/notification-settings/route.ts       # NEW: GET + PATCH
src/app/api/admin/notification-settings/test/route.ts  # NEW: POST (telegram | email)
src/components/admin-notification-center.tsx           # NEW: the page
src/components/admin-shell.tsx                         # + "Notifications" tab
src/components/admin-back-office.tsx                   # new tab id; read in-app options at alert time; drop per-browser sound/desktop toggles from Settings (keep banner colour)
src/app/admin/admin.css                                # styles for the page
docs/design.md                                         # short section
```

**Structure Decision**: single project. The page is its own component file (the back-office file is already very large). Business rules stay in two small lib modules.

## Key Design Decisions

1. **Rows per event + channel.** `NotificationPreference(event, channel, enabled, options?)`, unique on `(event, channel)`. Only event `new_reservation` exists now; adding events later needs no migration.
2. **Defaults live in code.** A missing row means the default: Telegram on, email on, in-app on with banner on, sound off, desktop off (today's behaviour). "Enabled" only matters where the channel is configured on the server.
3. **Server gating.** `notifications.ts` reads the settings once per booking. Telegram is skipped when its row is off. For email, only the staff message is skipped; the guest message is built and sent independently as before (the existing combined send is split so one flag does not affect the other).
4. **Reporting skipped channels.** A channel turned off returns `{ sent: false, reason: "Disabled in settings." }` in the booking response's `notifications`, so logs and the API stay explicit.
5. **In-app is client-side.** The alert code already runs in the browser when a new booking is detected. At that moment it fetches the current in-app options (one small request) and applies banner, sound and desktop flags. The list still updates because that path is untouched. Browser permission for desktop notifications stays per device.
6. **Status and test.** `GET` returns, per channel, `enabled`, `configured` and a short `missing` text; secrets are never returned. `POST .../test` sends a clearly marked test message to Telegram or the staff email address and returns `{ sent, reason? }`; the in-app test runs in the browser using the same alert functions.
7. **Fail safe.** If the settings read fails, treat everything as enabled; if a save fails, the UI reverts the switch and shows a message.
8. **Email recipients.** Stored in the email row's `options` as `{ to: string[] }` (max 5, each checked with `isValidEmail`, lower-cased, no duplicates). Effective recipients = saved list, else `RESERVATION_NOTIFY_EMAIL`. `readSmtpConfig` no longer requires the staff address: the sender settings alone are enough to send guest emails, and the staff message is only sent when recipients exist. The test email goes to the effective recipients.
9. **Old per-browser sound/desktop toggles** move to the new page (shared flags plus the per-device permission control). The banner colour stays per browser in Settings.
