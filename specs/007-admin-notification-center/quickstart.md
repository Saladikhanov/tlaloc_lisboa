# Quickstart: validating 007

Prereqs: dev server running against the throwaway database (`tlaloc-dev-pg`); apply the migration **with explicit variables**: `DATABASE_URL` and `DIRECT_URL` from `.env.local`, and check the datasource line says `127.0.0.1:54329 / tlaloc_dev` before it applies. Local `.env.local` has real Telegram/Resend settings, so use `delivered@resend.dev` as guest email.

1. **Defaults**: open the admin, Notifications tab: all three channels on; configured status shown; no rows in the table. Book -> Telegram, staff email and in-app banner all happen, as before.
2. **Telegram off**: switch off, reload (still off), book -> no Telegram message, email and in-app still work. Booking saved.
3. **Email off**: book with a guest email -> guest gets their emails, staff email is not sent.
4. **In-app off / options**: in-app off -> no banner/sound/desktop, list still updates; turn on, sound on -> next booking plays sound on every open device.
5. **Shared**: change a setting in one browser, open another browser/device -> same state.
6. **Not configured**: blank `TELEGRAM_CHAT_ID`, restart -> Telegram shows "not set up" with what is missing, no values; Send test reports a clear failure.
7. **Recipients**: in the email card set `test@resend.dev`-style address(es) (use `delivered@resend.dev`), save, Send test -> arrives there and the page names it; book -> alert goes there, not to the default; add an invalid address and a duplicate -> clear errors, nothing saved; clear all -> alerts use the server default again; with no default and none saved, email shows not ready but the guest still gets their own emails.
8. **Test**: Send test on Telegram and email -> marked test arrives, result shown; in-app Send test shows the banner (and sound/desktop if on).
9. **Failure**: stop the database or break the request -> the switch reverts with a message; with the settings read failing, bookings still alert on all channels.
10. **Auth**: call all three endpoints without a session -> 401.
11. **All off**: warning shown; bookings still saved and listed.
12. `npm run lint` and `npm run build` pass.
