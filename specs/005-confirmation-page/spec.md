# Feature Specification: Reservation confirmation page

**Feature Branch**: `005-confirmation-page`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "When staff open the Confirm link from the staff email or the Telegram alert, show a branded public-site page instead of silently confirming and landing on the plain booking form. The page shows the reservation details and a Confirm button; opening the link alone must not change the booking. Pressing Confirm confirms and shows a clear success state. Handle already confirmed, invalid or expired link, not found, cancelled/no-show/archived, double-taps and server errors. Works for both reservation flows. Links already sent keep working. Bilingual en/pt; staff links default to English. Not indexed; details shown only with a valid token. No guest notification; no admin login."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Review and confirm a booking from the alert (Priority: P1)

A staff member taps **Confirm reservation** in the alert email or the Telegram message. A page in the Tláloc style opens showing who is booking, the date and time, the number of guests, their phone number and any notes, with one clear **Confirm** button. Opening the page changes nothing. When they press the button, the booking becomes confirmed and the page switches to a clear success message with the mascot.

**Why this priority**: Today the link confirms instantly and drops staff on the plain booking form with no message, so they cannot tell it worked, cannot double-check details first, and a link scanner could confirm a booking by merely opening the link.

**Independent Test**: Make a booking, open the Confirm link from its alert: the page shows the correct details and the booking is still "new" in the admin; press Confirm: the page shows success and the admin shows "confirmed".

**Acceptance Scenarios**:

1. **Given** a new booking and a valid link, **When** staff open the link, **Then** the page shows name, date, time, guests, phone and notes (a dash for empty notes) and a Confirm button, and the booking status is unchanged.
2. **Given** that page, **When** staff press Confirm, **Then** the booking becomes confirmed and the page shows a success message with the mascot and the booking summary.
3. **Given** a link scanner or preview bot that only loads the link, **When** it opens the page, **Then** no booking changes.
4. **Given** a booking from either reservation flow, **When** staff open its link, **Then** the same page and behavior apply.
5. **Given** staff on a phone, **When** they open the page, **Then** the details and the Confirm button are readable and reachable without zooming or scrolling sideways.

---

### User Story 2 - Clear answers when the link cannot be used (Priority: P1)

If the link cannot confirm the booking, the page says why in plain words and what to do next, instead of failing silently.

**Why this priority**: Links expire after 24 hours and bookings can change before staff act; unclear failures make staff doubt the system.

**Independent Test**: Open an expired link, a tampered link, a link for a deleted booking, and links for confirmed, cancelled, no-show and archived bookings; each shows the right message and no Confirm button where it would be wrong.

**Acceptance Scenarios**:

1. **Given** a booking that is already confirmed, **When** staff open its link, **Then** the page says it is already confirmed, shows the details, and shows no error and no Confirm button.
2. **Given** a link that is invalid or older than 24 hours, **When** it is opened, **Then** the page says the link is invalid or expired, shows no booking details, and tells staff to confirm from the admin.
3. **Given** a booking that no longer exists, **When** its link is opened, **Then** the page says the booking was not found and points to the admin.
4. **Given** a booking that is cancelled, marked no-show or archived, **When** its link is opened, **Then** the page explains its state, shows the details, and offers no Confirm button.
5. **Given** a temporary server problem when pressing Confirm, **When** it fails, **Then** the page says it could not confirm right now, keeps the details, and offers a Try again button.
6. **Given** staff press Confirm twice (double tap or two staff members), **When** the second request arrives, **Then** the booking is confirmed once and the page shows the success or "already confirmed" state with no error.

---

### User Story 3 - Links already sent keep working (Priority: P2)

Alert emails and Telegram messages sent before this change contain the old-style link. Opening one leads to the new page rather than breaking or confirming silently.

**Why this priority**: Staff may open an alert hours after it was sent, possibly across a deployment.

**Independent Test**: Open an old-style link from an earlier email: the new page appears and nothing changes until Confirm is pressed.

**Acceptance Scenarios**:

1. **Given** an old-style confirm link for a booking from either flow, **When** it is opened, **Then** the new confirmation page for that booking appears and the booking is unchanged.
2. **Given** an old-style link that is expired or invalid, **When** it is opened, **Then** the "invalid or expired" state appears.

---

### Edge Cases

- A link whose token is valid but whose booking was removed after the alert was sent (not found state).
- Two staff open the same link; one confirms, the other then sees "already confirmed" on pressing Confirm.
- The page is opened in the other language by changing the language switch; all states exist in English and Portuguese.
- A very long name or notes: text wraps and the page stays usable.
- The link is forwarded or shared: anyone with a valid unexpired link can see the details and confirm, as with today's link; the 24-hour limit bounds this.
- Search engines or shared-link previews must not index the page or show booking details.
- Network drops after pressing Confirm: staff can reload or press Try again and get the correct state.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Opening a Confirm link MUST show a confirmation page for that booking and MUST NOT change the booking by itself.
- **FR-002**: The page MUST show name, date, time, number of guests, phone and notes, and MUST show them only when the link is valid and unexpired.
- **FR-003**: When the booking is new, the page MUST show one prominent Confirm button; pressing it MUST set the booking to confirmed and show a success state with the mascot and the booking summary.
- **FR-004**: The page MUST handle these states with distinct plain-language messages: already confirmed, invalid or expired link, booking not found, cancelled, no-show, archived, and temporary error (with Try again). Only the "new" state offers Confirm.
- **FR-005**: Confirming MUST be safe to repeat: a second press, or a press after someone else confirmed, MUST NOT error or create duplicate effects.
- **FR-006**: The page MUST work for bookings from both reservation flows.
- **FR-007**: Confirm links already sent (including old-style links from earlier emails and Telegram messages) MUST open the new page and MUST keep their 24-hour validity.
- **FR-008**: The page MUST exist in English and Portuguese with the same meaning in both, reachable through the site's language switch; links in alerts open it in English.
- **FR-009**: The page MUST follow the public site design (docs/design.md): square content, 2px buttons, chile as the main action color, sentence case, mascot used for the "booking confirmed" moment, mobile-first, visible keyboard focus, AA contrast, respects reduced motion.
- **FR-010**: The page MUST NOT be indexed by search engines, and MUST NOT expose the booking details in any link preview.
- **FR-011**: No admin login is required; the signed link is the only credential, as today.
- **FR-012**: Confirming MUST NOT send any message to the guest (a separate feature) and MUST NOT change email, Telegram or WhatsApp alerts.
- **FR-013**: The alert email and Telegram button MUST keep their current look and wording; only where the link leads changes.

### Key Entities

- **Confirmation link**: A signed link tied to one booking, valid for 24 hours; carries no personal data itself.
- **Booking (reservation)**: The reservation being confirmed, with name, date, time, guests, phone, notes and a status (new, confirmed, cancelled, no-show) and an archived flag.
- **Confirmation page state**: One of review, confirmed, already confirmed, invalid or expired, not found, cancelled/no-show/archived, error.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Staff can confirm a booking from an alert in two taps (open the link, press Confirm), including on a phone.
- **SC-002**: 100% of confirmations are visible to staff as an explicit success message; no confirmation ends on the plain booking form.
- **SC-003**: Opening a link (including by an automated scanner) changes a booking in 0% of cases.
- **SC-004**: Every one of the seven states (review, confirmed, already confirmed, invalid or expired, not found, cancelled/no-show/archived, error) shows a message that tells staff what happened and what to do next, in both languages.
- **SC-005**: 100% of links sent before this change still lead to the new page for the rest of their 24-hour life.
- **SC-006**: Pressing Confirm shows the result within 2 seconds under normal conditions.

## Assumptions

- Only staff use this page; guests never receive this link.
- Staff messages stay in English, so the default language of the page is English; Portuguese is available through the language switch. Constitution I requires both languages complete.
- "Confirmable" means status is new and the booking is not archived; every other state is explained without a Confirm button.
- The existing 24-hour link lifetime and signing stay as they are.
- Reservation details are acceptable to show to anyone holding a valid unexpired link, matching the information already in the alert email.
- The existing admin remains the place to handle bookings that cannot be confirmed from the link.
- Adding a guest "your reservation is confirmed" email is a separate feature and out of scope.
