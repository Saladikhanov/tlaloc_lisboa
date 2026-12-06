# Data Model: Reservation confirmation page

No schema change and no migration.

## Reads and writes

| Operation | Table | Condition |
|---|---|---|
| Load for review | `Reservation` (v1) or `ReservationV2` (v2) | by id from the verified token |
| Confirm | same | `UPDATE ... SET status = 'confirmed' WHERE id = ? AND status = 'new'` (v2 adds `AND archivedAt IS NULL`) |
| Reward sync | existing `syncRewardCodesForReservation` | only when the update changed a row |

## Page state (computed, not stored)

| State | Rule |
|---|---|
| `invalid` | token missing, bad signature or expired (24 h) |
| `not_found` | token valid, no row |
| `archived` | v2 row with `archivedAt` set (checked before status) |
| `cancelled` / `no_show` | row status |
| `already_confirmed` | row status `confirmed` |
| `review` | status `new` and not archived |
| `confirmed` | result of a successful confirm |
| `error` | unexpected failure while loading or confirming |

## Summary shown (never stored)

`name` (v1: first + last), `date`, `time`, `guests`, `phone`, `notes` (v1: occasion and notes joined; v2: other info). Shown only for `review`, `confirmed`, `already_confirmed`, `cancelled`, `no_show`, `archived` and `error` after a valid token; never for `invalid` or `not_found`.
