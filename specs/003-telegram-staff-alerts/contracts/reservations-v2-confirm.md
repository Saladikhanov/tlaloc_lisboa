> **Superseded by feature 005 (confirmation page).** `GET /api/reservations-v2/confirm` no longer changes
> anything: it redirects (307) to `/en/confirm/v2/{token}`, where staff press Confirm. The token format and
> 24 h lifetime below are unchanged. See `specs/005-confirmation-page/contracts/`.

# Contract: GET /api/reservations-v2/confirm

Mirror of `GET /api/reservations/confirm`, for v2 reservations.

**Query**: `token` = `<reservationId>.<expiresAtUnix>.<hmac>` (same format and 24 h TTL as v1, created by `createReservationV2ConfirmUrl`).

**Behaviour**
- Invalid or expired token → `307` redirect to `/en/reserve?confirm=invalid`.
- Valid token → set the v2 reservation status to `confirmed` (`updateReservationV2Status`), then `307` to `/{locale}/reserve?confirm=success`.
- Reservation not found / DB error → `307` to `/en/reserve?confirm=error`.

**Auth**: none beyond the signed token (same trust model as v1). Idempotent: confirming an already confirmed reservation keeps it confirmed.
