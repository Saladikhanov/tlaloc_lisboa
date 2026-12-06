# Contracts: 006

## POST /api/reservations (new-shape branch)
- `email` stays optional; when non-empty it is trimmed and must pass `isValidEmail`.
- Failure: `400 { "error": "<localized>", "code": "invalid_email" }`; nothing is saved.
- Success unchanged: `201 { data, message, notifications }`.

## POST /api/reservation-confirmation  (unchanged shape)
- Response unchanged except the `summary` gains `hasEmail: boolean` (never the address). Side effect after a `confirmed` result for kind `v2`: guest confirmation email scheduled (non-blocking). `already_confirmed`, invalid and error states send nothing.

## PATCH /api/admin/reservations-v2/[id]/status  (unchanged shape)
- Response unchanged. When `status = "confirmed"`, guest confirmation email scheduled (non-blocking, once only).

## Guest confirmation email
- Subject: `Reservation confirmed - Tláloc Restaurant` / `Reserva confirmada - Tláloc Restaurant`.
- Recipient: reservation email; locale from the reservation.
- Body: greeting, "your table is confirmed", date, time, guests, restaurant address and phone, note to contact the restaurant for changes. Plain-text alternative included.
