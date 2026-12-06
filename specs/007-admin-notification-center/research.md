# Research: 007 admin notification center

## Storage shape
- **Decision**: rows keyed by `(event, channel)` with `enabled` and an optional JSON `options` for in-app flags.
- **Rationale**: "more events later" without migrations; 3 rows today; mirrors how other settings tables work.
- **Alternatives**: one wide row with a boolean column per event+channel (a migration for every new event); env vars (not editable by staff).

## How changes reach open admin pages
- **Decision**: fetch current in-app options at alert time.
- **Rationale**: guarantees the next booking follows the latest saved state with no extra polling, server push or cache invalidation; one tiny request per booking.
- **Alternatives**: periodic refetch (delay and wasted requests); server-sent events (not reliable across serverless instances, as the existing polling note explains).

## Gating email without touching the guest message
- **Decision**: split the combined send so the staff message and guest message are decided separately; staff flag only affects the staff message.
- **Rationale**: spec requires guest emails to be unaffected.
- **Alternatives**: leave combined and skip both when off (violates FR-004).

## Default when nothing is saved or the read fails
- **Decision**: today's behaviour (enabled where configured).
- **Rationale**: nothing changes until staff touch settings; an outage of the settings table must not silence alerts.

## Test notifications
- **Decision**: server sends a clearly marked test to Telegram and the staff email; in-app test runs locally.
- **Rationale**: tests the real path (credentials, delivery) rather than a mock.
- **Alternatives**: "dry-run" validation only (would not prove delivery).

## Staff email recipients
- **Decision**: store recipients in the email row's `options` (`{ to: [...] }`, max 5) and fall back to `RESERVATION_NOTIFY_EMAIL`.
- **Rationale**: no new table; staff can change who is alerted without a developer; nothing changes until they do; also removes the current coupling where a missing staff address blocks guest emails.
- **Alternatives**: a separate recipients table (overkill for 5 addresses); env only (not editable by staff).

## Not covered
- WhatsApp, guest notifications, prices and usage counters (next feature); editing secrets, the Telegram chat or the email sender in the UI.
