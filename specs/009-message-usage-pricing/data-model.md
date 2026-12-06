# Data model: Message usage and pricing

## MessageUsage (new)
One row per successful send. No guest data.

| Field | Type | Rules |
|-------|------|-------|
| id | String (cuid) | primary key |
| channel | String | `email` \| `telegram` \| `whatsapp` |
| kind | String | `guest_request` \| `guest_confirmed` \| `staff_alert` \| `test` |
| recipients | Int | >= 1; staff email = number of addresses, everything else 1 |
| unitPriceE4 | Int | price per message in ten-thousandths of a euro at send time, >= 0 |
| sentAt | DateTime | default now(); indexed |

Index: `(sentAt)` and `(channel, kind)` is not needed at this volume; one index on `sentAt`.
Billable = `kind <> 'test'`. Row cost (E4) = `recipients × unitPriceE4`.

## MessagePricing (new, single row `default`)

| Field | Type | Rules |
|-------|------|-------|
| id | String | `"default"` |
| baseFeeCents | Int | >= 0, default 10000 (100.00 EUR) per billing period |
| billingDay | Int | 1 to 28, default 22; the day a billing period starts |
| chargeMessages | Boolean | default true; when false the total excludes message costs |
| setupPriceCents | Int? | one-off setup price, 1 to 10000000; set together with `setupMonthlyCents` and `setupFrom` or all null |
| setupMonthlyCents | Int? | part of each period's fee that pays it off, 1 to 1000000, not above the price |
| setupFrom | String? | period start date `YYYY-MM-DD` (a period start for the billing day; may be in the past); paid periods (a `MessageInvoice` row exists) from it count |
| nextBaseFeeCents | Int? | scheduled base fee, 0 to 1000000; set together with `nextBaseFeeFrom` or both null |
| nextBaseFeeFrom | String? | period start date `YYYY-MM-DD` (a period start for the billing day, later than the current period when set or changed); periods whose start is >= this date use `nextBaseFeeCents` instead of `baseFeeCents` |
| baseFeeItems | Json? | list of up to 8 `{label (1-60 chars), description (0-140 chars), amountCents (0-1000000), per: "month"\|"year"}`; null means the defaults (Vercel Pro 2200/month, Supabase Pro 2500/month, Domain 3500/year, Resend email 2000/month) |
| emailFreeAllowance | Int | whole number 0 to 1000000, default 3000; the first this many email recipients in a billing period (by send time, tests excluded) are not charged |
| emailStartCount | Int? | emails already sent before tracking, 0 to 1000000, set together with `emailStartPeriod` or both null |
| emailStartPeriod | String? | period start date `YYYY-MM-DD` (a period start for the billing day); the count applies to that period only |
| documentIssuer | String? | optional name printed at the top of the monthly summary, up to 80 characters, empty = null |
| documentFooter | String? | optional note printed at the bottom of the monthly summary, up to 200 characters, empty = null |
| emailPriceE4 | Int | >= 0, default 0 |
| telegramPriceE4 | Int | >= 0, default 0 |
| whatsappPriceE4 | Int | >= 0, default 0 |
| updatedAt | DateTime | auto |

Limits (validation): unit price 0 to 10.0000 EUR; base fee 0 to 10 000.00 EUR; billing day 1 to 28.
A missing row means the defaults above.

## MessageInvoice (new)
One row per billing period the developer marked paid. Deleting the row means "unpaid".

| Field | Type | Rules |
|-------|------|-------|
| id | String (cuid) | primary key |
| periodId | String | period start date `YYYY-MM-DD`, unique |
| amountCents | Int | total of the period when it was marked paid (snapshot) |
| paidAt | DateTime | when it was marked paid |
| note | String? | optional, up to 200 characters |

`MessagePricing.billingStart` (String?, period start date) is added: the first billed period; null means the first period with a recorded message (or the current one).

## MessageExtraCharge (new)
One row per one-off extra charge on a billing period.

| Field | Type | Rules |
|-------|------|-------|
| id | String (cuid) | primary key |
| periodId | String | period start date `YYYY-MM-DD`, indexed |
| label | String | 1 to 60 characters |
| amountCents | Int | 1 to 10000000 |
| note | String? | optional, up to 140 characters |
| createdAt | DateTime | default now() |

Period total = base fee for that period + message costs (when charged) + sum of its extra charges. Max 20 rows per period.

## AdminUser (existing, one column added)

| Field | Type | Rules |
|-------|------|-------|
| role | String | `admin` (default, so every existing account stays a normal admin) \| `developer` |

## Period summary (derived, not stored)
For billing period P (Lisbon, from the billing day) and each channel: counts per kind (sum of `recipients`), billable count, cost = sum(`recipients × unitPriceE4`) over billable rows, unit price(s) used (distinct prices in the month, shown as "x.xxxx" or "mixed: a, b"). Test counts shown separately. Each channel cost is rounded to cents and the total to invoice = baseFeeCents + the sum of those rounded channel costs, so the figures on screen always add up.

## Relationships
None to existing tables on purpose (no reservation ids), so deleting or archiving reservations never changes usage history.
