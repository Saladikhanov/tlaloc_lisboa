# Quickstart: validating the access log

Use the throwaway local database (see memory note: always pass `DATABASE_URL` and `DIRECT_URL` to Prisma; the default points at production).

1. Apply the migration to the throwaway database; start `npm run dev`.
2. Create a regular admin and use the existing developer account.
3. As the regular admin: sign in wrongly once, then correctly; open Reservations, Menu, Reservations; sign out.
4. As the developer: open the Access log tab.
   - Sign-ins shows the failed, success and sign-out entries (location "Unknown" locally; to test a city, send `x-vercel-ip-city: Lisbon` and `x-vercel-ip-country: PT` with curl).
   - Overview shows Reservations 2, Menu 1, others 0; "Include master admin" off hides the developer's own activity.
   - Sessions shows one ended session with a three-visit trail.
5. As the regular admin, request `/api/admin/access-log/overview`: expect 403, and no "Access log" tab in the nav.
6. Leave a session idle 5+ minutes: it shows idle, not active.
7. Alerts: set `MASTER_TELEGRAM_BOT_TOKEN` and `MASTER_TELEGRAM_CHAT_ID` (a test bot), sign in with a new-country header: one message arrives. Unset both: sign-in still works, nothing sent, no error.
8. Health: make the reservation save fail (stop the throwaway database or force an error): the master bot sends an urgent message, the Health view shows it, repeating the failure 20 times sends no more than one follow-up. Mark it resolved.
9. `npm run lint`, `npm test`, `npm run build` all pass.
