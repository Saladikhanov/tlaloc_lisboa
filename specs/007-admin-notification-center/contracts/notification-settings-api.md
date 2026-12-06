# Contracts: 007 (all require an admin session; otherwise 401)

## GET /api/admin/notification-settings
Response `200`:
```json
{ "data": {
  "event": "new_reservation",
  "channels": {
    "telegram": { "enabled": true, "configured": true, "missing": [] },
    "email":    { "enabled": true, "configured": true, "missing": [], "recipients": ["manager@example.com"], "usingDefault": false, "defaultMasked": "b***@tlaloc-restaurant.pt" },
    "in_app":   { "enabled": true, "options": { "banner": true, "sound": false, "desktop": false } }
  }
} }
```
`missing` holds plain-language labels, never values. Telegram missing items: "Telegram bot", "Telegram chat". Email: "Email sender settings", "Staff email address" (only when no recipient is saved and no server default exists). `recipients` are the addresses saved by staff; when empty, `usingDefault` is true and `defaultMasked` shows the server default partly hidden (or is absent if none).

## PATCH /api/admin/notification-settings
Body: `{ "channel": "telegram"|"email"|"in_app", "enabled"?: boolean, "options"?: ... }` (event defaults to `new_reservation`). For `in_app`, `options` is `{ banner?, sound?, desktop? }`; for `email`, `options` is `{ to: string[] }` (max 5; an empty list clears the saved recipients).
- `200` with the same shape as GET (the updated state).
- `400` for an unknown channel, wrong types, `options` on `telegram`, or an email list with an invalid address, a duplicate, or more than 5 entries (the error names the offending address).
- `500` `{ "error": "Could not save settings." }` on failure.

## POST /api/admin/notification-settings/test
Body: `{ "channel": "telegram" | "email" }`.
- `200 { "sent": true, "to"?: string[] }` or `{ "sent": false, "reason": "<short, no secrets>" }`. For email, `to` lists the effective recipients (server default partly hidden).
- `400` for any other channel (in-app is tested in the browser).
- The test message is clearly marked as a test and does not create or touch any reservation.

## Booking response (existing)
`notifications[]` entries for a disabled staff channel read `{ "channel": "...", "sent": false, "reason": "Disabled in settings." }`.
