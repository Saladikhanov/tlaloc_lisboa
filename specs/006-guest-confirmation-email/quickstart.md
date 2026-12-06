# Quickstart: validating 006

Prereqs: dev server and `tlaloc-dev-pg` running; Resend SMTP vars in `.env.local`; apply the migration (`npm run prisma:migrate`).

1. **Optional email**: on `/en/reserve` leave email empty -> booking is created; type `abc` -> blocked with a message at the field; also POST `/api/reservations` with `email: "abc"` -> `400 invalid_email`. Repeat in `/pt`. Success message differs with and without an email.
2. **Valid booking**: submit with a real inbox -> "received" email arrives; DB row has the email and `guestConfirmationEmailSentAt = null`.
3. **Confirm page**: open the staff confirm link, press Confirm -> success; guest "confirmed" email arrives in the booking language; the column is now set.
4. **Once only**: press Confirm again, reload the link, double-tap, and set status new -> confirmed in the admin -> no second email.
5. **Admin path**: new booking, confirm from `/admin` -> one email.
6. **Failure**: blank `SMTP_PASS`, confirm -> success state still shown, log line `[email] confirmation ...` (no address), column back to `null`; restore SMTP, toggle admin status new -> confirmed -> email is sent.
7. **No email / cancelled**: confirm a row with no email -> works, nothing sent, and the confirm page and the admin card show "No email, contact by phone" (en/pt); cancelled or archived rows send nothing.
8. **Render**: `node scripts/preview-emails.mjs` -> check confirmed variants (en/pt, 600px/375px, light/dark).
9. `npm run lint` and `npm run build` pass.
