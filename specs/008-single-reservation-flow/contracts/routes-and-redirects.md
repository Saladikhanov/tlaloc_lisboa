# Contracts: 008

## Kept / renamed endpoints
| Endpoint | Change |
|----------|--------|
| `POST /api/reservations` | Single booking endpoint, current form shape only; legacy first/last-name shape -> `400` with a clear error, nothing saved |
| `GET /api/reservations/availability` | Single availability endpoint (unchanged shape) |
| `GET/POST/PATCH/DELETE /api/admin/reservations[/...]` | One admin set, current shape (replaces the `-v2` set and the legacy set); `/status`, `/new`, `/archive-tests` kept |
| `POST /api/reservation-confirmation` | Body `{ token }`; a legacy `kind` field is ignored |
| `GET /api/admin/reward-codes/redeem` etc. | Unchanged except no version in payloads |

## Removed endpoints
`/api/reservations-v2` (POST), `/api/reservations-v2/availability`, `/api/admin/reservations-v2/**`, legacy `/api/admin/reservations/[id]` shape, `/api/reservations/confirm` and `/api/reservations-v2/confirm` handlers (replaced by redirects).

## Redirects (307, in `next.config.ts`)
| Old address | Goes to |
|-------------|---------|
| `/:locale/reserve-v2` | `/:locale/reserve` |
| `/:locale/confirm/v1/:token` and `/:locale/confirm/v2/:token` | `/:locale/confirm/:token` |
| `/api/reservations/confirm?token=T` and `/api/reservations-v2/confirm?token=T` | `/en/confirm/T` |

## Confirmation page
`/[locale]/confirm/<token>` (also tolerates a preceding path segment). Same states as feature 005. New links in emails and Telegram are generated as `/en/confirm/<token>`.

## Realtime / polling payloads
New-reservation events and summaries no longer carry a version field.

## Rewards
`syncRewardCodesForReservation(reservationId)` takes only the id; reward records returned to the admin no longer include version labels.
