# API contracts

All routes are `dynamic = "force-dynamic"`, `Cache-Control: no-store`, and need the signed admin cookie (401 otherwise). Routes under `access-log` need the developer role (403 for others).

## POST /api/admin/activity  (any signed-in admin)
Body `{ "kind": "visit" | "ping", "area"?: TabId }`. `area` required for `visit` and must be a known tab id (else 400). Updates `lastActivityAt`; for `visit` adds an area visit unless the same area was logged for the session in the last 60 s. Cookie without a session id: `204`, nothing recorded. Always `204` on logging errors.

## GET /api/admin/access-log/overview
Query `period=today|7d|30d|custom`, `from`, `to` (YYYY-MM-DD, Europe/Lisbon), `includeMaster=0|1`.
Returns `{ areas: [{ area, visits, people }], signInsByDay: [{ date, success, failed }], activePeople, activeNow: [{ username, lastActivityAt }], avgSessionMinutes, sessionsPerPerson: [{ username, sessions, lastSeen }] }`. All known areas are listed, zero included.

## GET /api/admin/access-log/events
Query `username`, `outcome`, `from`, `to`, `includeMaster`, `cursor`, `limit` (default 50, max 200), `format=csv`.
Returns `{ items: [event], nextCursor }` (only the last 12 months); outcome also allows `blocked`; with `format=csv` returns the filtered rows as `text/csv` (no paging, capped at 10,000).

## GET /api/admin/access-log/sessions
Query `username`, `status=active|idle|ended|expired`, `from`, `to`, `includeMaster`, `cursor`, `limit`.
Returns `{ items: [{ id, username, startedAt, lastActivityAt, endedAt, status, durationMinutes, ip, country, city, browser, os, device }], nextCursor }`.

## GET /api/admin/access-log/sessions/[id]
Returns the session plus `visits: [{ area, createdAt }]` in time order. 404 if unknown.

## Existing routes changed
- `POST /api/admin/login`: records success (creates session, cookie carries its id) or failed; opportunistic prune. Response unchanged.
- `POST /api/admin/logout`: ends the session and records `signout`. Response unchanged.
- `GET /api/admin/session`: unchanged (already returns role; the UI uses it to show or hide the tab).

## Environment
- `MASTER_TELEGRAM_BOT_TOKEN`, `MASTER_TELEGRAM_CHAT_ID`: optional; both required to send alerts. Added to `.env.example`. Not exposed to the client.

## GET /api/admin/access-log/health  (developer only)
Query `status=open|resolved|all` (default open), `cursor`, `limit`. Returns `{ items: [problem], nextCursor, openCount }`.

## POST /api/admin/access-log/health/[id]/resolve  (developer only)
Marks the problem resolved. `204`; 404 if unknown.

## Internal (not HTTP)
`reportProblem({ kind, place, message, severity })`: never throws, 3 s timeout on the Telegram send.

## POST /api/admin/health-report  (any signed-in admin)
Body `{ "kind": "client_error" | "api_error", "area": TabId, "place": string, "message": string, "status"?: number }`. Validates `area` against the tab allowlist, `status` 500 to 599 for `api_error`, caps `place` (path with ids masked) and `message` (200, redacted). At most 10 accepted per session per minute (others dropped silently). Always `204`.

## GET /api/admin/access-log/people/[username]  (developer only)
Returns that account's sessions, sign-in events and area visits merged in time order (last 12 months), paged.
