# Contract: confirmation API

## POST /api/reservation-confirmation

Request (JSON): `{ "kind": "v1" | "v2", "token": "<signed token>" }`

Behaviour: verify the token (signature, 24 h expiry); load the booking; if it is `new` (and not archived for v2) run the conditional update; return the resulting state.

Response `200` (always JSON, also for non-success states):

```json
{ "state": "confirmed" | "already_confirmed" | "cancelled" | "no_show" | "archived" | "invalid" | "not_found" | "error",
  "summary": { "name": "...", "date": "YYYY-MM-DD", "time": "HH:MM", "guests": "2", "phone": "...", "notes": "..." } }
```

- `summary` is present for `confirmed`, `already_confirmed`, `cancelled`, `no_show`, `archived`; absent for `invalid`, `not_found`.
- Malformed body or unknown `kind` → `400 { "state": "invalid" }`.
- Database or unexpected failure → `500 { "state": "error" }` (nothing changed).
- No cookies or admin session needed. Responses are `Cache-Control: no-store`. The token is never logged.

## Legacy links (no state change)

- `GET /api/reservations/confirm?token=T` → `307 /en/confirm/v1/T`
- `GET /api/reservations-v2/confirm?token=T` → `307 /en/confirm/v2/T`
- Missing token → `307` to the same page with the path token `invalid`, which renders the "invalid" state.
