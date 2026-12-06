# Data Model: 008

## Reservation (the single record, existing table "ReservationV2")

No column changes. Fields: `id`, `locale`, `fullName`, `phone`, `email?`, `date`, `time`, `guests`, `otherInfo?` (notes), `isRead`, `isTest`, `status`, `archivedAt?`, `guestConfirmationEmailSentAt?`, `createdAt`, `updatedAt`.

## LegacyReservation (existing table "Reservation", unused)

Schema model kept only so the table stays in the schema. No code reads or writes it. Fields unchanged: `firstName`, `lastName`, `phone`, `email`, `date`, `time`, `guests`, `occasion?`, `notes?`, `isRead`, `status`, `createdAt`.

## Copy mapping (legacy -> Reservation)

| Legacy | Reservation |
|--------|-------------|
| `id` | `id` (same) |
| `locale` | `locale` |
| `firstName` + `lastName` | `fullName` = trimmed "first last" |
| `phone` | `phone` |
| `email` | `email` |
| `date`, `time`, `guests` | same |
| `occasion` + `notes` | `otherInfo` = non-empty parts joined with " / ", else null |
| `isRead` | `isRead` |
| (none) | `isTest` = false |
| `status` | `status` |
| (none) | `archivedAt` = null, `guestConfirmationEmailSentAt` = null |
| `createdAt` | `createdAt`; `updatedAt` = `createdAt` |

Rules: insert only when the id does not exist yet (`ON CONFLICT (id) DO NOTHING`); never update or delete any existing row; running it again changes nothing.

## RewardCode (unchanged data)

`originReservationId` / `usedByReservationId` keep pointing at the same ids, now present in the single table. `originReservationVersion` / `usedByReservationVersion` stay in the table but are no longer read or written (existing "v1"/"v2" labels are ignored).

## Verification invariants

- Count in the single table after = 297 + 4 (if none of the 4 existed) and the number of legacy rows is still 4.
- Every legacy id exists in the single table.
- Every reward-code reservation reference that resolved before still resolves.
- Reward totals by status are the same before and after.
