# Data Model: 006

## ReservationV2 (changed)

| Field | Type | Notes |
|-------|------|-------|
| `email` | `String?` (unchanged column) | Optional. When present it is validated and stored trimmed; empty means no email is ever sent. |
| `guestConfirmationEmailSentAt` | `DateTime?` (**new**) | Set atomically when the confirmation email is claimed for sending; cleared if sending is skipped or fails. `null` = not sent. |

### Rules
- Claim condition: `status = confirmed` AND `archivedAt IS NULL` AND `email IS NOT NULL` AND `guestConfirmationEmailSentAt IS NULL`.
- Never cleared on a status change; a reservation emailed once is never emailed again, even if re-confirmed.
- Migration is additive and nullable, safe for the running app.
