# Quickstart: validating restaurant closures

## Setup
- Throwaway Postgres only. Pass both `DATABASE_URL` and `DIRECT_URL` to every Prisma command; the default points at production.
- `npm run prisma:migrate`, then `npm run dev`, sign in to `/admin`.
- Telegram: use a **separate test bot**. Set `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, `TELEGRAM_ADMIN_USER_IDS`, expose the app over HTTPS, then run `node scripts/telegram-webhook.mjs <https url>`.

## Checks
1. **Planned closure**: add one starting in 3 days. Home and reserve show the notice in `/en` and `/pt`; the days are disabled with a reason; `/llms.txt` lists it.
2. **Refusal**: open the booking form, add a closure for the chosen day in another tab, submit. A clear closed message appears.
3. **Overlap**: add overlapping dates; saving is refused and names the other closure.
4. **Existing bookings**: book a day, then close it. The back office lists the booking; its status is unchanged.
5. **Sudden**: "Close today" on the Today tab; status shows closed with the next open day; reopen.
6. **Calendar**: start a closure from a day; open an existing one; a time block on the same day survives deleting the closure.
7. **Festive**: Christmas closures (two ranges) give one festive notice; summer gives a plain one. Check phone width, keyboard and reduced motion.
8. **Telegram**: the group's command menu lists both commands. Run `/close` (today, and a later day) and `/open` from an allowed and a not-allowed account; double tap; tap after 5 minutes; check a back office holiday is not offered by `/open`.
9. **Past**: with dates in the past, no notice remains; copy the closure and check nothing is published before saving.

## Gates
`npm run lint`, `npm test`, `npm run build`, `node scripts/check-contrast.mjs`.
