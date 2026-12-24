# Contract: closures API

## Public: `GET /api/closures`
`200 { "data": [ { "startDate", "endDate", "reason" } ] }`: all closures not yet ended.
Includes future ones not yet announced (the date picker needs the days) with reason `other`. Never returns note or author.

## Booking: `POST /api/reservations` (existing)
A closed day answers `400 { "code": "closed", "error": <message in the guest's language> }`.

## Admin (session cookie required; 401 otherwise)
| Route | Body | Result |
|---|---|---|
| `GET /api/admin/closures` | | all closures, newest first, including note and author |
| `POST /api/admin/closures` | startDate, endDate, reason, noticeDays?, note? | 201; `400` invalid; `409 { conflict }` on overlap |
| `PATCH /api/admin/closures/[id]` | same fields | 200; `400`, `404`, `409` |
| `DELETE /api/admin/closures/[id]` | | 200; `404` |
| `POST /api/admin/closures/today` | | closes today with reason `sudden`; `409` if already closed |
| `DELETE /api/admin/closures/today` | | reopens (R7); `409` if today has no sudden closure |

Affected bookings (FR-014) are computed in the back office from the reservations it already loads:
status `new` or `confirmed`, not archived, date inside the range and today or later.
