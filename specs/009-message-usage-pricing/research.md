# Research: Message usage and pricing

## Where messages are sent today
`src/lib/notifications.ts` is the only place that sends:
- **Email**: `deliverReservationEmails` sends up to two mails (staff to the recipient list, guest "request received"); `sendGuestConfirmedEmail` sends the guest "confirmed" mail; `sendStaffTestEmail` sends the staff test.
- **Telegram**: `postTelegramMessage` (alerts via `sendTelegramAlert`, and the settings test).
- **WhatsApp**: `sendReservationWhatsApp` sends one message to the guest and one to staff via Twilio.

Each already knows whether the send succeeded, so counting a success needs no new provider calls.

## Decisions

**D1: Record where the send succeeds, not in the routes.**
Chosen: call `recordMessageUsage` right after each successful provider call inside `notifications.ts`. Rationale: only there do we know the real outcome, the channel, the number of recipients and whether it was a test. Alternative rejected: counting in routes from the returned status, which loses recipient counts and per-message detail.

**D2: One row per send, not per-day counters.**
Chosen: a `MessageUsage` row per successful send with channel, kind, recipients and the price at that moment. Rationale: price changes mid-month keep old prices exactly (FR-006); the volume is tiny; any later breakdown is possible. Alternative rejected: counters per day/channel, which cannot hold per-message prices.

**D3: Price snapshot as integer ten-thousandths of a euro.**
Chosen: `unitPriceE4` (Int; 0.0100 EUR = 100). Rationale: exact sums with no float error, supports 4 decimals (WhatsApp rates are often fractions of a cent). Cost in a month = sum(recipients × unitPriceE4), shown rounded to cents at the end. Alternative rejected: Prisma `Decimal`, which adds client-side Decimal handling for no benefit here.

**D4: Pricing in its own single-row table.**
Chosen: `MessagePricing` with id `"default"`, like `TutorialSettings` and `RewardProgramSettings`. A missing row means defaults (base fee 100.00 EUR, all prices 0). Alternative rejected: reusing `NotificationPreference` JSON, which mixes billing with on/off switches.

**D5: Base fee and billing day are single current values.**
They live in `MessagePricing` and apply to every period as saved now. Changing the fee rewrites the base line of past periods, and changing the billing day re-cuts which messages fall in which period (message costs stay fixed because prices are stored per row). Accepted and stated in the UI note; frozen per-period terms would be an additive change later. Billing day is limited to 1-28 so every month has it.

**D6: Billing periods in Europe/Lisbon, computed in code.**
A period starts at Lisbon midnight on the billing day and ends at Lisbon midnight on the same day of the next month. Period id = its start date (`YYYY-MM-DD`). The period containing a moment: if the Lisbon day-of-month >= billing day, it starts this month, otherwise last month. Convert Lisbon midnights to UTC instants with `Intl.DateTimeFormat` (as other modules do) and query `sentAt >= start AND < end`. DST-correct without a library.

**D7: Summaries computed on read with a grouped query.**
`groupBy(channel, kind)` summing `recipients` and `recipients × unitPriceE4` (computed in JS from a small row set per group of identical price: group by channel, kind, unitPriceE4). No stored totals.

**D8: Recording must not hurt the send path.**
Wrap in try/catch; log only the channel and a short reason, never addresses or text. It is awaited (one insert) so serverless does not drop it, but it runs after the result is decided and cannot change it.

**D9: Tests excluded from billing by kind.**
`kind = "test"` rows are stored and shown on their own line; totals filter them out.

**D10: Migration and rollout.**
Additive tables, applied locally first (always with explicit `DATABASE_URL` and `DIRECT_URL` pointing at the throwaway database). Production migration only with the owner's explicit approval. Counts start at deploy; no back-fill.

**D11: Developer role carried in the signed session.**
Today the session token is `<expiry>.<hmac of "admin:<expiry>">` and says nothing about who signed in. Chosen: add `AdminUser.role` (`admin` default, `developer`), and sign the role into new tokens (`<expiry>.<role>.<hmac of "<role>:<expiry>">`). The old two-part token still verifies and means role `admin`, so signed-in staff are not logged out. Login returns the role; `getAdminSessionRole(token)` reads it; the developer-only routes check it and answer 403. Alternatives rejected: a second shared password typed into the tab (weaker, not tied to an account), or a hard-coded username check (brittle).

**D12: Developer account from environment.**
`DEV_ADMIN_USERNAME` and `DEV_ADMIN_PASSWORD` (documented in `.env.example`, set in Vercel, never committed). At login, if they are set and that user does not exist it is created with role `developer` (same bootstrap idea as the first admin); the password is hashed like every other. It never overwrites an existing account. The existing admin keeps role `admin`.
