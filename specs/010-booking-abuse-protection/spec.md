# Spec: Booking abuse protection

**Branch**: `015-booking-abuse-protection` | **Date**: 2026-12-07 | **Status**: approved by the owner of the repo in conversation

## Problem
`POST /api/reservations` had no rate limit and no bot check. A script could fill slots, flood staff alerts,
use up the billable message count, and make the "request received" email go to a stranger's address
over and over (risking the Resend sender reputation).

## Requirements
- **FR-001** Bots that fill a hidden field, or submit sooner than 3 seconds after the form opened, get a normal-looking success reply and nothing is saved or sent.
- **FR-002** At most 6 bookings per IP address per hour, and 4 per phone number per day. Over the limit: HTTP 429, a short message in the guest's language, `Retry-After`.
- **FR-003** The guest "request received" email is sent at most 3 times per address per day and at most 30 times per hour in total. Over a limit the booking is still saved and staff are still alerted; only the guest copy is skipped. Known throwaway domains never get the guest copy.
- **FR-004** An email whose domain cannot receive mail (no MX and no address record) is refused with a field message; a DNS error or timeout accepts the email.
- **FR-005** The form suggests a fix for common provider typos (`gmial.com` → `gmail.com`) without blocking.
- **FR-006** Guests with no email, or with a normal booking, notice no change.

## Out of scope
CAPTCHA (Cloudflare Turnstile) is a possible later step; mailbox-existence checks (not reliable).

## Data
New table `BookingAttempt` (ip, phoneKey, email, guestEmailSent, createdAt): one row per saved booking, deleted after 2 days. No names, no message text.

## Checks
See `quickstart` steps in the PR description: honeypot, fast submit, the three limits, typo hint, bad domain, normal booking.
