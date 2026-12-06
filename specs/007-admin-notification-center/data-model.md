# Data Model: 007

## NotificationPreference (new table)

| Field | Type | Notes |
|-------|------|-------|
| `id` | `String` cuid | primary key |
| `event` | `String` | `new_reservation` for now |
| `channel` | `String` | `telegram` \| `email` \| `in_app` |
| `enabled` | `Boolean` | channel switch for this event |
| `options` | `Json?` | in_app: `{ banner: boolean, sound: boolean, desktop: boolean }`; email: `{ to: string[] }` (staff recipients, max 5); telegram: none |
| `createdAt` / `updatedAt` | `DateTime` | |

Unique on `(event, channel)`.

### Defaults (when no row exists)
- telegram: enabled
- email: enabled, no saved recipients (falls back to the server default)
- in_app: enabled, options `{ banner: true, sound: false, desktop: false }`

### Rules
- Saving upserts the single row for that `(event, channel)`.
- Unknown `event` or `channel` values are rejected by the API.
- `options` for `in_app` is validated to the three booleans; for `email` to `{ to }` with at most 5 distinct, valid addresses (trimmed, lower-cased); not accepted for `telegram`.
- Effective email recipients = `options.to` when non-empty, otherwise `RESERVATION_NOTIFY_EMAIL`.
- Rows are never required: absence means default.
- Migration is a new table only (backward-compatible).
