# Research: 006 guest confirmation email

## Email optional
- **Decision**: keep the email optional; validate format only when present; flag emailless bookings to staff.
- **Rationale**: phone is the primary contact for restaurant guests; a required email can lose bookings; a later feature adds WhatsApp for phone-only guests.
- **Alternatives**: required email (more reach, higher form drop-off).

## Once-only sending
- **Decision**: nullable `guestConfirmationEmailSentAt` claimed atomically with a conditional `updateMany`.
- **Rationale**: the admin status endpoint updates unconditionally, so "status changed" alone cannot guarantee once-only (confirmed -> new -> confirmed). A claim works for every path and for concurrent callers.
- **Alternatives**: send only on the new -> confirmed transition (fails the toggle case, needs previous status in the admin path); in-memory flags (lost on serverless).

## Non-blocking send
- **Decision**: `after()` from `next/server` in the route handlers.
- **Rationale**: keeps the confirm response fast and lets the function finish sending on Vercel; matches the "server-after-nonblocking" guidance.
- **Alternatives**: awaiting the send (adds SMTP latency, up to the 15 s timeout, to the staff click); fire-and-forget without `after()` (may be killed on serverless).

## Failure handling
- **Decision**: release the claim when the send is skipped or fails; log `[email] confirmation failed: <reason>` with the reservation id only.
- **Rationale**: lets a later confirmation retry; never logs the guest address or secrets.
- **Alternatives**: keep the claim (a transient SMTP failure would permanently suppress the email); retry queue (new infrastructure, violates simplicity).

## Email validation
- **Decision**: one small shared pure function, pragmatic check (not full RFC), used client and server.
- **Rationale**: no new dependency; browsers' `type="email"` is lenient and server must not trust the client.
- **Alternatives**: validation library (new dependency); regex only on the client (bypassable).

## Email content
- **Decision**: new `buildGuestConfirmedEmail` in `email-templates.ts`, same palette, button-less (nothing to click), with date/time/guests, address and phone, "contact us to change or cancel" line.
- **Rationale**: reuses the feature 004 layout and dark-mode handling.

## Scope
- v1 flow untouched (no longer used). Telegram/staff notifications unchanged.
