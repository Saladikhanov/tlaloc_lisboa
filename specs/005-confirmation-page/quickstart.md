# Quickstart: validate the confirmation page

## Prerequisites
`npm run dev`, throwaway database `tlaloc-dev-pg` running, `.env.local` as set up. Create a test booking (name "test") in each flow and generate its link: the staff email and Telegram alert contain it; on localhost use the email text or the server's `[...]` output, or ask for the link built with `createReservationConfirmUrl` / `createReservationV2ConfirmUrl`.

## Scenarios
1. **Review, no change (US1, SC-003)**: open the link. Page shows name, date, time, guests, phone, notes and a Confirm button; the admin still shows the booking as new. Run `curl` on the link as well (a scanner): booking still new.
2. **Confirm (US1)**: press Confirm. Success state with mascot and summary; admin shows confirmed. Repeat for both flows (v1 and v2).
3. **Phone width**: 375 px: no sideways scroll, button reachable, details readable.
4. **Already confirmed (US2)**: reopen the same link, then press Confirm in a second tab opened before: "Already confirmed", no error.
5. **Invalid / expired (US2)**: change one character of the token; expired token (edit the clock or sign one with a past expiry): "invalid or expired", no details.
6. **Not found**: delete a test v1 booking, then open its link: "not found".
7. **Cancelled / no-show / archived**: set each state in the admin (archive a v2 booking), open the link: the matching message, details shown, no Confirm button.
8. **Double tap**: press Confirm twice quickly: one confirmation, no error.
9. **Error and retry**: stop the database, press Confirm: "Could not confirm right now" with Try again; start the database, press Try again: success.
10. **Old links**: open `/api/reservations/confirm?token=T` and `/api/reservations-v2/confirm?token=T`: redirected to the new page, booking unchanged until Confirm.
11. **Language**: use the language switch on the page: same booking in Portuguese, token intact; all states exist in pt.
12. **Privacy**: view source: `noindex`, `no-referrer`, generic title, no booking data in meta tags; `/robots.txt` disallows `/en/confirm` and `/pt/confirm`.
13. **Alerts**: the email and Telegram **Confirm** buttons lead to the new page (on an HTTPS deployment for Telegram).
14. **Gates**: `npm run lint`, `npm run build`; audit the page with `web-design-guidelines` and `vercel-react-best-practices`.
