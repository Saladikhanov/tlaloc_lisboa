# Quickstart: validate Telegram staff alerts

## Prerequisites
1. Create a bot with @BotFather (`/newbot`), copy the token.
2. Create a staff group, add the bot, send any message, open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy the group `chat.id`.
3. Put `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in `.env.local` (never commit). Start `npm run dev`. The throwaway Postgres (`tlaloc-dev-pg`) must be running.

## Scenarios
1. **Alert arrives (US1)**: submit a reservation on `/en/reserve` and on the v2 flow. Expect one message per booking with name, date, time, guests, phone, notes (dash when empty). On localhost the **Confirm** button is absent (HTTP); the server log says so.
2. **Confirm button**: on a deployed/preview HTTPS URL (or with `APP_BASE_URL` set to an HTTPS tunnel and the same secrets), tap **Confirm**. Expect redirect to `/{locale}/reserve?confirm=success` and the reservation shown as confirmed in the admin. Check both v1 and v2 bookings.
3. **Unconfigured (US2)**: empty both variables, restart, submit. Expect 201, reservation saved, server log `[telegram] skipped: ...`, nothing in Telegram.
4. **Provider failure (US2)**: set a wrong token. Expect 201, reservation saved, log `[telegram] failed: 401 ...`, no token in the log.
5. **Hostile text**: name `<b>*x*_y_</b>` and notes of 5000 characters. Expect plain text shown and notes truncated; no send error.
6. **Regression**: email and WhatsApp behave exactly as before with Telegram on and off; the 201 response lists a `telegram` entry in `notifications`.
7. **Gates**: `npm run lint` and `npm run build` pass.
