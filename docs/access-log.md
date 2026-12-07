# Access log and health alerts (feature 018)

Only the master admin (the `developer` account) can see this. It is the Access log tab in the back office.

## What is stored, and why
| Data | Why | Where |
|---|---|---|
| Sign-in attempts: username as typed, result (signed in, failed, blocked, signed out), time, IP address, approximate location (country, region, city), browser, operating system, device type | See who uses the back office and spot suspicious sign-ins | `AdminAccessEvent` |
| Sessions: who, start, last activity, end, same IP/location/device details | Session length, who is online now | `AdminSession` |
| Area visits: which back-office tab was opened, by whom, when | See which features are used | `AdminAreaVisit` |
| Problems: kind, place (route with ids masked), a redacted message of at most 200 characters, count, times | Health view and Telegram alerts | `HealthProblem` |

Never stored: passwords, session tokens, guest names, phone numbers, emails, request bodies. Messages are masked for emails, phone numbers and long tokens.

IP address and location are personal data about staff. They are shown only to the master admin and never on public pages.

## Location
Approximate location comes from the headers Vercel adds to every request (`x-vercel-ip-country`, `x-vercel-ip-country-region`, `x-vercel-ip-city`). No IP address is sent to any outside service. It is approximate (VPNs and mobile networks can show a nearby city) and shows "Unknown" locally.

## Retention
12 months. Older rows are not shown or exported, and are deleted whenever someone signs in.

## Master admin hidden by default
Master admin sign-ins, sessions and visits are recorded but hidden from the lists, overview and export unless "Include master admin" is switched on. Failed and blocked attempts against the master username are always shown.

## Telegram alerts (separate master bot)
Set `MASTER_TELEGRAM_BOT_TOKEN` and `MASTER_TELEGRAM_CHAT_ID` (see `.env.example`). This is a different bot from the staff alert bot. If either is empty nothing is sent and nothing breaks. Alerts are plain text.

| Alert | When |
|---|---|
| Sign-in from a new country | A successful sign-in from a country that account has not used before (an account's first sign-in is not flagged) |
| Master account signed in | Any successful sign-in of the developer account |
| Sign-in lock-out | Once, when repeated failed attempts reach the limit |
| Reservation failed to save | Urgent; a guest reservation could not be stored |
| Server error | An unexpected error in a page or API route |
| Notification failed | Email, WhatsApp or the staff Telegram bot failed to deliver (the reservation is saved) |
| Back office screen error / request failed | A crash in the back-office page, or an admin API call that answered 5xx |

Repeats of the same problem send the first alert at once and then at most one follow-up every 15 minutes. If the database itself is down, the alert is still sent (throttled in memory) and says it could not be recorded.

Limits: this only sees errors the running app reports. If the whole site or Vercel is down nothing is sent; use an outside uptime check for that.

The bot picture is `docs/master-bot-avatar.png` (set it with BotFather `/setuserpic`).
