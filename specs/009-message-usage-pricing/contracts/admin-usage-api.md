# Contracts: admin usage API

All routes require the admin session (`isAdminRequestAuthenticated`); otherwise `401 {"error":"Unauthorized"}`. Responses carry `Cache-Control: no-store`.

## GET /api/admin/message-usage?period=YYYY-MM-DD
Any signed-in admin. `period` is the period's start date; optional; default is the current period; a date that is not a period start for the saved billing day gives `400 {"error":"Unknown period"}`.

```json
{
  "data": {
    "role": "admin",
    "period": { "id": "2026-11-22", "label": "22 Nov - 21 Dec 2026" },
    "periods": [{ "id": "2026-11-22", "label": "22 Nov - 21 Dec 2026" }],
    "firstRecordedAt": "2026-12-07T10:15:00.000Z",
    "totalRecords": 42,
    "pricing": {
      "baseFee": "100.00",
      "billingDay": 22,
      "chargeMessages": true,
      "email": "0.0100", "telegram": "0.0000", "whatsapp": "0.0500"
    },
    "channels": [
      {
        "channel": "email",
        "configured": true,
        "kinds": { "guest_request": 12, "guest_confirmed": 9, "staff_alert": 12 },
        "billable": 33,
        "tests": 2,
        "unitPrices": ["0.0100"],
        "cost": "0.33"
      }
    ],
    "messagesCost": "0.33",
    "charged": true,
    "total": "100.33"
  }
}
```
Channels always list all three (zeros when empty). `periods` runs from the first recorded period (or the current one) up to the current one, newest first. `role` tells the page whether to show the editing controls; it is a convenience only, the server enforces it. When `pricing.chargeMessages` is false, `charged` is false and `total` equals the base fee (channel `cost` values are still the computed estimates). Amounts are strings in euros with fixed decimals.

## PUT /api/admin/message-usage/pricing
Body: `{ "baseFee": "100.00",
      "billingDay": 22, "email": "0.0100", "telegram": "0", "whatsapp": "0.05" }` (strings or numbers, euros).

- `200` with the same `pricing` object as above.
- `400 {"error":"..."}` for empty, negative, non-numeric, more than 4 decimals (prices) or 2 decimals (base fee), or above the limits, or a billing day outside 1-28. Nothing is saved on error.
- Applies from the moment it is saved; existing rows keep their stored price.

## Payment status (feature addition)
`GET /api/admin/message-usage` also returns, for every admin:
```json
"periods": [{ "id": "2026-11-22", "label": "22 Nov - 21 Dec 2026", "status": "open" },
            { "id": "2026-10-22", "label": "22 Oct - 21 Nov 2026", "status": "unpaid" }],
"invoice": { "status": "unpaid", "amount": "100.00" },
"outstanding": { "total": "100.00", "periods": [{ "id": "2026-10-22", "label": "22 Oct - 21 Nov 2026", "total": "100.00" }] }
```
`status` is `open` (still running), `unpaid` or `paid`. For a paid period `invoice` is `{ "status": "paid", "amount": "100.00", "paidAt": "...", "note": "..." }` (amount is the snapshot). `outstanding` counts finished unpaid periods only. `pricing.billingStart` is the period start id or null.

## PUT /api/admin/message-usage/invoices
Developer only (401, 403 as above). Body `{ "period": "2026-10-22", "paid": true, "note": "Bank transfer" }`. `paid:false` removes the mark. `400` for an unknown period, a period that has not ended (`"The period has not ended yet."`), or a note over 200 characters. `200` with the same body as `GET` for that period (so `invoice`, `outstanding` and period statuses are fresh).

`PUT /api/admin/message-usage/pricing` also accepts `chargeMessages` (boolean; default true when omitted) and `billingStart` (period start date for the saved billing day, or empty to clear); `400` when it is not a valid period start or lies in the future.

## Base fee breakdown (feature addition)
`GET` also returns, for every admin: `"baseFeeBreakdown": { "items": [{ "label": "Vercel Pro", "description": "Keeps the website and the back office online, fast and secure.", "amount": "22.00", "per": "month", "monthly": "22.00" }, { "label": "Domain", "amount": "35.00", "per": "year", "monthly": "2.92" }], "covered": "69.92", "remainder": "30.08" }`. `monthly` is rounded to cents per line; `covered` is the sum of the rounded lines; `remainder` is `max(0, baseFee - covered)`. `remainderLabel` and `remainderDescription` explain the remainder line. `pricing.baseFeeItems` holds the editable lines `[{ label, amount, per, description }]`. `PUT .../pricing` accepts `baseFeeItems` (omitted = unchanged); `400` for more than 8 lines, an empty or over-long name, an explanation over 140 characters, a bad amount, or `per` other than month/year.

## Scheduled base fee change (feature addition)
`pricing` also returns `nextBaseFee` (euros string or null) and `nextBaseFeeFrom` (period start id or null). The selected period's `pricing`-derived figures use the fee for that period: the summary adds `"baseFee": "100.00"` (the fee that applies to the selected period) and `"upcomingFee": { "from": "2028-06-22", "fromLabel": "22 Jun 2028", "baseFee": "70.00" }` or null when none is scheduled in the future of the selected period. `PUT .../pricing` accepts `nextBaseFee` and `nextBaseFeeFrom` (both or neither; both empty clears). `400` when only one is given, the fee is invalid, the date is not a period start for the saved billing day, or it is not later than the current period (an unchanged, already stored schedule is accepted). Nothing is saved on error.

## Setup balance (feature addition)
`GET` returns, for every admin (read-only), `setup`: `{ "price": "1500.00", "monthly": "50.00", "from": "2026-12-22", "fromLabel": "22 Dec 2026", "periodsCounted": 0, (paid periods counted) "paid": "0.00", "remaining": "1500.00", "paidOffBy": "2029-06-22", "paidOffByLabel": "22 Jun 2029", "done": false }` or `null` when not set. `pricing` also carries `setupPrice`, `setupMonthly` and `setupFrom` for the developer's form. `PUT .../pricing` (developer only) accepts `setupPrice`, `setupMonthly`, `setupFrom` (all or none; all empty clears); `400` when only some are given, an amount is invalid or out of range, the monthly part is above the price, or the date is not a period start for the saved billing day.

## Extra charges (feature addition)
`GET` also returns `extraCharges: [{ "id": "...", "label": "Loyalty page", "amount": "150.00", "note": "..." }]` and `extraTotal` for the selected period, and `total` includes it. `POST /api/admin/message-usage/extra-charges` (developer only: 401, 403) body `{ "period": "2026-12-22", "label": "...", "amount": "150", "note": "..." }` -> `200` with the same body as `GET` for that period; `400` for an unknown or not yet started period, a bad name, amount or note, more than 20 in the period, or a paid period (`"This period is marked paid. Mark it unpaid first."`). `DELETE` same route, body `{ "period": "2026-12-22", "id": "..." }`, same errors; removes one charge. Nothing is changed on error.

## Free email allowance (feature addition)
`pricing.emailFreeAllowance` (number) is returned for every admin and saved by `PUT .../pricing` (developer only; optional, omitted = unchanged; `400` for a non-integer, negative or above 1000000 value). Each entry of `channels` also has `free` (messages not charged in the period; always 0 for Telegram and WhatsApp) and the email entry has `freeAllowance`. `cost` is the cost of the messages beyond the allowance, so `total` stays the sum of the lines.

## Starting email count (feature addition)
`pricing` also carries `emailStartCount` and `emailStartPeriod` (both null when unset); `PUT .../pricing` (developer only) accepts both (both or neither; both empty clears); `400` for a non-integer, negative or above 1000000 count, or a date that is not a period start for the saved billing day. Each `channels` entry has `before` (the starting count when the selected period is the start period, else 0; always 0 except email), and the email line shows used = `before` + `free`.

## Monthly summary texts (feature addition)
`pricing` also carries `documentIssuer` and `documentFooter` (string or null, returned to every admin because they are printed on the summary); `PUT .../pricing` (developer only) accepts both (optional, omitted = unchanged, empty string clears); `400` when the issuer is over 80 or the footer over 200 characters. Nothing is saved on error.

## DELETE /api/admin/message-usage (reset usage)
Developer role only: no session `401`; normal admin `403 {"error":"Developer access required."}`.
Body must be `{ "confirm": true }`; otherwise `400 {"error":"Confirmation required."}` and nothing is deleted.
`200 {"data":{"deleted": 42}}`. Deletes every `MessageUsage` row (all periods). Pricing, billing day and accounts are untouched. Not reversible.

## Session and login changes
- `POST /api/admin/login` signs the account's role into the session cookie (same cookie name and flags).
- `GET /api/admin/session` returns `{ authenticated, role }` (`role` omitted when not signed in).
- Old cookies (no role) are still valid and mean `admin`.

## Internal (not HTTP)
`recordMessageUsage({ channel, kind, recipients })` in `src/lib/message-usage-store.ts`: never throws; reads current pricing; inserts one row. Called from `notifications.ts` after each successful send.
