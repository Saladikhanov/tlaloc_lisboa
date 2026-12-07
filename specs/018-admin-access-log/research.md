# Research: Admin access log

## Location
- **Decision**: read `x-vercel-ip-country`, `x-vercel-ip-country-region`, `x-vercel-ip-city` (city is URL-encoded, decode it). Missing headers give "Unknown".
- **Rationale**: free, no IP leaves the app, no maintenance. Confirmed in the clarify session.
- **Alternatives**: third-party lookup (privacy), bundled database file (upkeep). Kept as a later fallback.

## Device / browser
- **Decision**: a small pure user-agent parser (browser, OS, device type) in `request-context.ts`; store parsed fields plus a truncated raw string (200 chars).
- **Rationale**: Constitution VIII (no new dependency); only a few families matter (Chrome, Safari, Firefox, Edge; iOS, Android, Windows, macOS, Linux).
- **Alternatives**: `ua-parser-js` (new dependency for little gain).

## Session identity
- **Decision**: add a random session id to the signed cookie. New format `<expiry>.<role>.<sid>.<signature>` (signature over `role:expiry:sid`). Old 2- and 3-part tokens still validate and simply have no session id, so no one is signed out on deploy and their visits are not tracked until they sign in again.
- **Rationale**: ties visits and sign-out to one session without a database lookup on every request.
- **Alternatives**: database session table checked on every request (slower, bigger change to auth).

## What counts as an area visit
- **Decision**: the client posts the active tab id when the tab changes and on first load. The server validates it against an allowlist and ignores a repeat of the same area for the same session within 60 seconds. Background polling is never reported.
- **Rationale**: the back office is one page with client-side tabs, so server page requests can't tell areas apart.

## Last activity and "active"
- **Decision**: the client sends a throttled heartbeat (at most every 2 minutes) only after real input (pointer or key) while the page is visible. Visits also refresh last activity. Active means last activity within 5 minutes.
- **Rationale**: existing 30-second data refreshes must not keep a session looking active.

## Session status
- **Decision**: stored `endedAt` and `endReason` only for sign-out. Status is derived: signed out; expired (not ended and now is past start + 8 h); active (last activity within 5 min); idle (otherwise).

## Retention
- **Decision**: delete rows older than 12 months during sign-in writes (same approach as `recordLoginFailure`); no scheduled job.

## Master-admin filtering
- **Decision**: store the role on sessions and events; queries exclude the developer role unless `includeMaster=1`. A failed attempt counts as master only if the typed username belongs to a developer account.

## Telegram alerts
- **Decision**: a separate master bot using Telegram's Bot API over `fetch` (same approach as the staff bot), configured by `MASTER_TELEGRAM_BOT_TOKEN` and `MASTER_TELEGRAM_CHAT_ID`, documented in `.env.example`. Unset means skipped. Sent for new-country sign-in, lock-out reached (when the failure count first hits the limit, so one per lock-out) and any master-account sign-in. The send is awaited with a short timeout (3 s) and errors are swallowed, so sign-in cannot hang or fail.
- **Rationale**: the owner wants alerts for themselves only, on their own bot, not mixed with staff alerts. Keeps staff notification settings untouched.
- **Alternatives**: reuse the staff bot (rejected by the owner); email (not configured in production yet).
- **Setup note**: the owner creates the bot with BotFather and gets the chat id; the token never goes in the repo.

## Health watch
- **Decision**: three sources feed one `reportProblem()`: (1) Next.js `instrumentation.ts` `onRequestError` for unexpected server errors in pages and routes (no code changes in each route); (2) an explicit call where the reservation save fails (the existing `catch` in the reservation route), marked urgent; (3) explicit calls where notification sending already reports "failed". Problems are stored in one `HealthProblem` table keyed by (kind, place, error name) with a count and times; an alert is sent on first occurrence or reopening, and at most one follow-up per 15 minutes while it continues.
- **Redaction**: only the error name, a message truncated to 200 characters with emails, phone numbers and digits sequences masked, and the route path with ids replaced by placeholders. Request bodies and headers are never read.
- **Rationale**: no new service (Sentry is the usual answer, but constitution VIII says no new service without need, and one owner with one bot is enough for now).
- **Limit**: it only sees errors the running app reports. Site fully down needs an external uptime check (out of scope).

## Back-office errors that the server hook cannot see
- **Decision**: `AdminBackOffice` installs, in one effect, a `window` `error` and `unhandledrejection` listener and a thin wrapper around `window.fetch` that reports responses with status 500 to 599 for `/api/admin/**` (restored on cleanup). Reports go to `POST /api/admin/health-report` using the original fetch so it can never recurse. Same dedupe per (area, place, status) once per minute on the client, plus a per-session limit on the server.
- **Rationale**: many admin routes catch their own errors and answer 500, so `onRequestError` never fires; this covers every route at once instead of editing each one. No third-party tool.
- **Not reported**: 4xx responses (validation, unauthorized), aborted requests, network loss on the user's device (not a platform fault).

## Work after the response (serverless)
- **Decision**: alerts, event writes that are not needed for the response, and `reportProblem` calls in the guest reservation path run inside Next's `after()` so they finish after the response is sent and cannot delay it or be killed when the function ends. Where `after()` is not available (instrumentation), the call is awaited with the 3 second timeout.
- **Alerts are plain text**: no `parse_mode`, since usernames are typed by anyone.
- **Blocked attempts**: logged as `blocked`, at most 5 per address per hour.
- **Retention in queries**: every list and export query adds `createdAt >= now - 12 months`; the prune on login is only housekeeping.
