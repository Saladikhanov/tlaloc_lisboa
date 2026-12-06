# Feature Specification: Telegram alerts for staff

**Feature Branch**: `003-telegram-staff-alerts`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Telegram alerts for staff: when a new reservation request is created, send a message to a staff Telegram group via a bot. The message contains guest name, date, time, guests, phone, notes and a Confirm link. Free, staff-only (guests keep using email). Must fail safely (never block or fail the reservation; skipped when not configured) and log a server warning when skipped or failed. Sits alongside the existing email/WhatsApp notifications."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff get an instant alert for every new reservation (Priority: P1)

A guest submits a reservation request on the website (either reservation flow). Within seconds, a message appears in the staff Telegram group with who is booking, when, for how many people, their phone number and any notes, plus a Confirm button. Staff do not need to be watching the admin or their email.

**Why this priority**: This is the whole feature. It replaces paid WhatsApp alerts with a free channel staff already use on their phones.

**Independent Test**: With the alert channel configured, submit a reservation through each flow and confirm one message arrives in the staff group with the correct details.

**Acceptance Scenarios**:

1. **Given** the staff alert channel is configured, **When** a guest submits a valid reservation request, **Then** one message appears in the staff group containing guest name, date, time, number of guests, phone and notes.
2. **Given** the same setup, **When** staff tap the Confirm button under the message, **Then** it opens the same confirmation page the email alert already links to.
3. **Given** the guest left optional fields empty (notes, email), **When** the message is sent, **Then** empty fields show a dash and the message is still complete and readable.
4. **Given** the guest booked in Portuguese or English, **When** staff receive the alert, **Then** the message is in English, matching the existing staff email.

---

### User Story 2 - A broken or missing alert channel never affects bookings (Priority: P1)

If the alert channel is not set up, or Telegram is unreachable or rejects the message, the guest's reservation is still saved and the guest sees the normal success result. The problem is visible to the owner in the server logs.

**Why this priority**: The constitution requires that reservations are never lost; alerts are best-effort.

**Independent Test**: Submit a reservation with the channel unconfigured, then with an invalid configuration; both bookings are saved and succeed, and each leaves a warning in the server log.

**Acceptance Scenarios**:

1. **Given** the alert channel is not configured, **When** a guest submits a reservation, **Then** the reservation is saved, the guest sees success, no message is sent, and a "skipped" warning is logged.
2. **Given** the channel is configured but Telegram rejects or cannot be reached, **When** a guest submits a reservation, **Then** the reservation is saved, the guest sees success, and a "failed" warning with the reason is logged.
3. **Given** Telegram is slow to respond, **When** a guest submits a reservation, **Then** the guest is not left waiting noticeably longer for the result.

---

### Edge Cases

- Guest text (name, notes) contains characters that could break message formatting or inject links: the message must show them as plain text.
- Very long notes: the message is shortened to stay within Telegram's message size limit rather than failing.
- Two reservations submitted at the same moment: each produces its own message.
- Bot removed from the group or group changed: treated as a failure (logged), not a crash.
- The existing email and WhatsApp alerts keep working unchanged whether or not this channel is configured.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST send one staff alert message to the configured Telegram group for each new reservation request, in both reservation flows.
- **FR-002**: The message MUST include guest name, date, time, number of guests, phone and notes, using a dash for empty values.
- **FR-003**: The message MUST include a Confirm button that opens the existing staff Confirm link for that reservation.
- **FR-004**: The message MUST be in English.
- **FR-005**: The reservation MUST be saved before any alert is attempted, and an alert problem MUST NOT fail, delay noticeably, or roll back the booking.
- **FR-006**: When the channel is not configured, System MUST skip sending and log a warning stating it was skipped.
- **FR-007**: When sending fails, System MUST log a warning with the reason, without exposing secrets.
- **FR-008**: Guest-provided text MUST be shown as plain text and truncated if it exceeds the message size limit.
- **FR-009**: Alerts are for staff only; guests MUST NOT receive anything through this channel.
- **FR-010**: Existing email and WhatsApp alerts MUST behave exactly as before.
- **FR-011**: The channel credentials MUST be documented in the example environment file and MUST NOT be committed or logged.

### Key Entities

- **Staff alert**: A one-way message about a new reservation request, sent to the staff group. Holds guest name, date, time, party size, phone, notes, and a Confirm button. Not stored.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Staff see the alert in the group within 10 seconds of a guest submitting a reservation, in at least 95% of cases when the channel is healthy.
- **SC-002**: 100% of reservations are saved and shown as successful to the guest regardless of alert channel state (unconfigured, rejected, unreachable).
- **SC-003**: Every skipped or failed alert leaves a visible warning in the server log.
- **SC-004**: Staff can confirm a reservation from the alert in two taps (open the link, confirm).
- **SC-005**: Running staff alerts adds no recurring cost.

## Assumptions

- Staff already use Telegram and will add the bot to one shared group; one group is enough for now.
- The owner creates the bot and provides its credentials and the group identifier; setup steps will be documented.
- The Confirm link is the one already used in the staff email.
- English-only text is acceptable because the existing staff email is English and the constitution's bilingual rule covers guest-facing text only.
- Alerts are sent for new requests only; confirmation, cancellation and edits are out of scope.
- The Confirm button only opens the existing confirm link; confirming inside Telegram without opening a page (in-chat confirmation) is out of scope and may be a separate feature.
- Existing email and WhatsApp channels remain; removing WhatsApp is a separate decision.
