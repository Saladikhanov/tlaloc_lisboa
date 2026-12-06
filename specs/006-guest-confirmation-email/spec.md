# Feature Specification: Optional guest email and automatic confirmation email

**Feature Branch**: `006-guest-confirmation-email`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Automatic guest confirmation email: when staff confirm a reservation and the guest left an email, automatically send a branded 'Your reservation is confirmed' email (en/pt), once per reservation, best-effort. The email stays optional on the booking form; guests who leave only a phone are contacted by staff, and staff are shown clearly who has no email. (A later feature adds optional WhatsApp and usage counters.)"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guest can leave an email, staff see who has none (Priority: P1)

A guest filling in the public reservation form may enter an email address (optional). If they do, it must be valid and they will be emailed. Staff can tell at a glance which reservations have no email and need a manual call or message.

**Why this priority**: The email is what the automatic message depends on, and staff must not miss guests who cannot be emailed.

**Independent Test**: Submit the form with the email empty, with an invalid email, and with a valid email. Empty and valid ones create a booking; the invalid one does not. Staff see the marker on the empty one.

**Acceptance Scenarios**:

1. **Given** the reservation form, **When** the guest leaves email empty and submits, **Then** the booking is created without an email.
2. **Given** the guest enters a malformed email, **When** they submit, **Then** a clear message (in the page language) appears next to the field and nothing is saved.
3. **Given** a valid email, **When** the guest submits, **Then** the booking is saved with the email and the "reservation received" email is sent to it.
4. **Given** a request that bypasses the form with a malformed email, **When** it reaches the server, **Then** it is rejected with a clear error and nothing is saved.
5. **Given** a reservation with no email, **When** staff see it on the confirmation page or the admin reservation card, **Then** a clear "No email, contact by phone" note is shown.
6. **Given** the email field on the form, **When** displayed, **Then** it explains the benefit (get your confirmation instantly by email) instead of just saying "optional", while still being clearly optional.
7. **Given** the form success message, **When** the guest gave an email, **Then** it says a confirmation email will follow once the restaurant confirms; when they gave none, it says the restaurant will contact them by phone.

---

### User Story 2 - Guest is told automatically when staff confirm (Priority: P1)

When staff confirm a reservation, the guest automatically receives a branded "Your reservation is confirmed" email in the language of their booking, showing date, time, number of guests, and the restaurant's address and phone.

**Why this priority**: This is the point of the feature: the guest knows the booking is secured without waiting for a call.

**Independent Test**: Create a booking with a real email, press Confirm on the staff confirmation page, and check the guest receives exactly one confirmation email with the right details and language.

**Acceptance Scenarios**:

1. **Given** a new reservation with a guest email, **When** staff press Confirm on the confirmation page, **Then** the reservation becomes confirmed and the guest receives the confirmation email.
2. **Given** a new reservation, **When** staff confirm it from the admin back office, **Then** the guest receives the same email.
3. **Given** a booking made in Portuguese, **When** confirmed, **Then** the email is in Portuguese; otherwise English.
4. **Given** the email, **When** opened, **Then** it matches the look of the other branded emails and shows date, time, guests, address and phone.

---

### User Story 3 - Sent once, never blocks the confirmation (Priority: P2)

The guest is never emailed twice, and a mail problem never affects the booking.

**Why this priority**: Duplicate emails look careless, and a failed email must never undo or block a confirmation.

**Independent Test**: Double-tap Confirm, reopen an already-used link, and confirm with email delivery switched off. Verify at most one email is sent and the reservation stays confirmed.

**Acceptance Scenarios**:

1. **Given** a reservation that is already confirmed, **When** the link is opened again, Confirm is pressed again, or two staff confirm at the same moment, **Then** no further email is sent.
2. **Given** email delivery is misconfigured or failing, **When** staff confirm, **Then** the reservation is still confirmed, staff see the normal success state, and the failure is logged without secrets.
3. **Given** an older reservation with no email, **When** it is confirmed, **Then** confirmation succeeds and no email is attempted, with no error.
4. **Given** a reservation that is cancelled, no-show or archived, **When** a confirm is attempted, **Then** no email is sent.

---

### Edge Cases

- A guest leaves only a phone: the booking works, no email is sent at any point, and staff contact them manually.
- A guest uses a mistyped but well-formed address: the email goes to that address and may bounce; this is accepted (no verification step).
- Email with surrounding spaces or capital letters: trimmed and accepted if otherwise valid.
- The same confirmation arrives from the staff page and the admin at the same time: only one email is sent.
- The email provider is slow: the confirmation response is not held up for long.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The public reservation form MUST keep the email optional; when an email is entered it MUST be a valid address, otherwise a clear, localized (en/pt) message is shown.
- **FR-002**: The server MUST reject new reservation requests whose email is present but malformed, with a clear localized error, and MUST NOT save them; an empty email is accepted.
- **FR-003**: The email MUST be stored with the reservation and trimmed of surrounding spaces.
- **FR-013**: The email field label or hint MUST tell the guest why to fill it in (instant confirmation by email), in en and pt, while keeping it clearly optional.
- **FR-004**: The form success message MUST match what the guest will receive: a confirmation email when an email was given, otherwise a phone contact.
- **FR-005**: When a reservation changes from new to confirmed, by the staff confirmation page or the admin back office, the system MUST automatically send the guest a "Your reservation is confirmed" email.
- **FR-006**: The confirmation email MUST be in the booking's language (en or pt), use the same branded look as the existing guest/staff emails, and show date, time, number of guests, and the restaurant's address and phone.
- **FR-007**: The confirmation email MUST be sent at most once per reservation: repeated confirm attempts, reopened links, and simultaneous confirmations MUST NOT cause another send.
- **FR-008**: Sending MUST be best-effort: a failed, slow or unconfigured email MUST NOT fail, delay noticeably, or undo the confirmation, and failures MUST be logged without secrets or the full address.
- **FR-009**: Reservations without an email MUST confirm normally, send nothing, and show staff a clear "No email, contact by phone" note on the confirmation page and the admin reservation card.
- **FR-010**: No confirmation email MUST be sent for reservations that are cancelled, no-show or archived, or when the status changes to anything other than confirmed.
- **FR-011**: The existing "reservation received" email to the guest MUST keep working for guests who gave an email.
- **FR-012**: Out of scope: the legacy (v1) reservation flow, which is no longer used and is left untouched; WhatsApp messages; cancellation emails; marketing consent; email address verification.

### Key Entities

- **Reservation (new-shape)**: optionally carries a guest email in addition to name, phone, date, time, guests, notes, status and language.
- **Confirmation email**: one message per reservation, triggered by the first transition to confirmed.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of reservations that have an email have a valid one, and 0 emailless reservations are rejected.
- **SC-002**: A guest receives the confirmation email within 1 minute of staff pressing Confirm (when email delivery is configured).
- **SC-003**: Across any number of repeated confirm attempts on one reservation, the guest receives exactly one confirmation email.
- **SC-004**: With email delivery failing, 100% of confirmations still succeed and the staff page shows success.
- **SC-005**: Staff can tell in under 5 seconds, from the reservation card or confirmation page, whether a guest will receive an email.

## Assumptions

- The reservation record already has a place for the guest email (optional), so the email itself needs no data change; only the "sent" marker is new.
- A later feature will add optional WhatsApp delivery and message price and usage counters; this feature does not build either, but keeps the guest-notification step separate from the email specifics so another channel can be added.
- Email delivery is the same already-set-up sending service used by the existing emails; if it is unconfigured the send is skipped and logged.
- The restaurant's address, phone and logo come from the same shared details as the existing branded emails.
- Staff confirmation by the admin back office already exists for new-shape reservations and shares the same "new to confirmed" transition.
- Only the current reservation flow is in scope. The legacy (v1) flow is no longer used and is not changed; its removal is a separate cleanup.
- Admin-created reservations behave the same way: email optional, none means no email and the same note.
