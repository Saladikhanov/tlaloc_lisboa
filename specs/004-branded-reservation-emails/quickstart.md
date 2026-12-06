# Quickstart: validate branded emails

## Prerequisites
- Feature 003 present on the branch (v2 confirm route).
- For real sends: Resend SMTP variables in `.env.local` (already set up), `npm run dev`, throwaway database `tlaloc-dev-pg` running.

## Scenarios
1. **Preview all variants**: `node scripts/preview-emails.ts <output-dir>` writes guest-en, guest-pt and staff HTML. Open each in Chrome.
2. **Layout**: check at 600 px and 375 px: brand header, details block, footer, Confirm button (staff). No horizontal scroll.
3. **Dark mode**: emulate `prefers-color-scheme: dark`; text readable, button unchanged, no unreadable pairs.
4. **Images blocked**: block the logo request; wordmark and all details still visible.
5. **Hostile text**: name `<b>x</b> & "y"`, notes of 5000 characters; shown as plain text, notes truncated, layout intact, no injected links.
6. **Plain text**: view source of the text part for both emails; same details, staff text includes the Confirm URL.
7. **Real send (both flows, both languages)**: submit bookings through `/api/reservations` (new shape), the legacy shape and `/api/reservations-v2`; confirm one guest email (only when an email is given) and one staff email each, correct language, and the Confirm button works for both flows (on an HTTPS deployment).
8. **Failure safety**: set a wrong SMTP password, submit a booking: expect 201, booking saved, log line `[email] failed: ...`, no crash. Restore the password.
9. **Client check (owner)**: view a real send in Gmail (phone and web), Apple Mail and, if available, Outlook; judge brand fit (SC-006).
10. **Gates**: `npm run lint` and `npm run build`.
