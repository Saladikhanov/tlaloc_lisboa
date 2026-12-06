# Feature Specification: Branded reservation emails

**Feature Branch**: `004-branded-reservation-emails`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Restyle the existing reservation emails (guest 'reservation received' in en/pt for both reservation flows, and the staff 'new reservation request' email with its Confirm button) so they match the website's public design: same brand look, typography feel, colors, square content shapes, Confirm styled as the main action. Robust across mail clients (Gmail, Apple Mail, Outlook, dark mode, mobile), plain-text fallback, bilingual for guests, reservation details shown clearly, restaurant contact info/footer, never break or delay sending. No change to who receives what or to Telegram/WhatsApp."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Guests receive a reservation email that looks like Tláloc (Priority: P1)

A guest books a table and receives an email that is immediately recognizable as coming from the restaurant: the same paper-and-teal look as the website, the Tláloc name, a clear "we received your request" message, the booking details laid out so they can be checked at a glance, and the restaurant's address and phone number at the bottom. It reads well on a phone and in their language (English or Portuguese).

**Why this priority**: The guest email is the restaurant's first impression after booking and the main place a guest checks their details. Today it is plain text.

**Independent Test**: Make a booking in each language through each reservation flow and open the email in Gmail on phone and desktop; it shows the branded layout, correct language, correct details, and a footer with address and phone.

**Acceptance Scenarios**:

1. **Given** a guest booked in English, **When** they open the email, **Then** it shows the Tláloc brand header, an English confirmation-of-receipt message, a details block (name, date, time, guests, phone, optional notes), and a footer with address, phone and website.
2. **Given** a guest booked in Portuguese, **When** they open the email, **Then** every word is Portuguese, with correct accents.
3. **Given** the guest's mail app blocks images, **When** they open the email, **Then** the message and details are fully readable; only the logo image is missing and the restaurant name still appears as text.
4. **Given** the guest uses dark mode, **When** they open the email, **Then** text stays readable and the Confirm/brand colors do not become unreadable.
5. **Given** a mail client that cannot show styled emails, **When** the email is opened, **Then** a clean plain-text version with the same details is shown.

---

### User Story 2 - Staff get a clear, branded alert with a prominent Confirm button (Priority: P1)

Staff receive a "new reservation request" email in the same visual style with the booking details first and a large, obvious **Confirm** button as the main action, in both reservation flows.

**Why this priority**: Staff act on this email; the Confirm button must be unmistakable and work on phones. The v2 flow's staff email currently has no Confirm button at all.

**Independent Test**: Make a booking in each flow; the staff email shows the details and a Confirm button that opens the confirmation page and confirms that booking.

**Acceptance Scenarios**:

1. **Given** a new reservation in either flow, **When** staff open the email, **Then** the details appear above a single prominent Confirm button styled as the site's main action (chile red, small corner radius).
2. **Given** a mail client that renders buttons poorly, **When** staff open the email, **Then** the Confirm link is still visible and tappable (button, plus the link shown as text below it).
3. **Given** staff view the plain-text version, **When** they read it, **Then** it contains the same details and the Confirm link.

---

### User Story 3 - Emails never get in the way of bookings (Priority: P2)

Restyling must not make sending slower or less reliable, and must not change who is emailed.

**Why this priority**: Constitution IV: reservations are never lost; email stays best-effort.

**Independent Test**: Book with email configured and with it unconfigured; the booking succeeds either way and recipients are unchanged.

**Acceptance Scenarios**:

1. **Given** the restyled emails, **When** a reservation is made, **Then** the guest still gets exactly one email (only if they gave an address) and the team address still gets exactly one email.
2. **Given** a guest's text contains characters like `<`, `&` or quotes, **When** the emails are built, **Then** they are shown as plain text and cannot alter the layout or inject links.
3. **Given** the guest left optional fields blank (notes, email), **When** the emails are built, **Then** blank values are omitted or shown with a dash and the layout stays intact.

---

### Edge Cases

- Very long names or notes: the layout wraps; notes are shortened so the email stays small enough that Gmail does not clip it.
- Outlook desktop (limited styling support): the email is simpler but still legible, correctly ordered, with a working Confirm link.
- Web fonts unavailable in most mail clients: a safe fallback typeface is used and the layout does not depend on it.
- The logo cannot be loaded (blocked or offline): text wordmark remains.
- A guest with no email address (second flow): no guest email is sent, as today.
- Local development: images and links must not break when the site address is not public.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The guest "reservation received" email MUST use a branded layout matching the public site: paper background, deep-teal text and header, chile red as the single hot accent, square content blocks, 2px-radius buttons, no gradients or emoji.
- **FR-002**: The guest email MUST show a header with the Tláloc name (text) and logo, a short headline and sentence saying the request was received and will be confirmed shortly, a details block (name, date, time, guests, phone, notes if any), and a footer with address, phone number and website.
- **FR-003**: The guest email MUST be fully in Portuguese or English according to the guest's chosen language, with the same meaning in both and correct diacritics (e.g. "Tláloc").
- **FR-004**: The staff "new reservation request" email MUST use the same visual style, in English, with details first and a single prominent **Confirm** button as the main action.
- **FR-005**: The staff email MUST include a Confirm button for reservations from both reservation flows (the second flow has none today), opening the existing signed, 24-hour confirmation link; the link MUST also be shown as plain text below the button.
- **FR-006**: Every email MUST include a plain-text alternative with the same details (and the Confirm link for staff).
- **FR-007**: Emails MUST remain readable with images blocked, on narrow phone screens, and in dark mode; text contrast MUST meet AA.
- **FR-008**: The layout MUST degrade gracefully in clients with limited styling support (e.g. Outlook desktop): same order and content, still legible, Confirm link working.
- **FR-009**: Guest-provided text MUST be shown as plain text only and MUST NOT be able to alter layout or insert links.
- **FR-010**: Restyling MUST NOT change recipients, subjects' meaning, the number of emails sent, the Telegram/WhatsApp alerts, or the best-effort behavior (a missing or failing email setup must not fail the booking).
- **FR-011**: Each email MUST stay small enough not to be clipped by common mail clients and MUST NOT noticeably slow down the booking response.
- **FR-012**: Copy follows the site's rules: sentence case for headings and buttons, plain and specific wording.

### Key Entities

- **Guest email**: Sent to the guest's address after a booking; branded, bilingual; contains receipt message, booking details, restaurant contact footer.
- **Staff email**: Sent to the team address after a booking; English; contains booking details and the Confirm action.
- **Brand style**: The set of colors, type feel, shapes and tone taken from the public site design, applied consistently to both emails.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a visual check of both languages and both emails, 100% of required elements (brand header, details, footer, Confirm button for staff) appear and are correct in Gmail (web and phone), Apple Mail and Outlook desktop.
- **SC-002**: With images blocked, 100% of the information and the Confirm action remain available.
- **SC-003**: All text meets WCAG AA contrast in light and dark presentation.
- **SC-004**: Staff can confirm a booking from the email on a phone in two taps (open, confirm), for bookings from both reservation flows.
- **SC-005**: No booking fails or is noticeably slower (under 0.5 s added) because of the new emails; recipients and email counts are identical to before.
- **SC-006**: A person who knows the website judges the emails to be from the same brand (owner sign-off on a test send).

## Assumptions

- The site's public design (`docs/design.md`) is the source of truth for colors and tone; the admin look is not used.
- Brand web fonts cannot be relied on in email, so a clean system sans-serif is used with the same hierarchy and spacing; this is accepted as "typography feel".
- The logo/mascot is shown small in the header only, with the text name as fallback; the mascot is not used as a large illustration.
- The restaurant's address (R. do Cruzeiro 1, Alcântara, Lisbon), phone and website are taken from the existing site footer and contact details.
- The Confirm button for the second reservation flow reuses the confirmation route introduced with feature 003 (Telegram alerts); this feature depends on it.
- The email subjects, sender address and recipients stay as they are today.
- Guest-facing change only for wording and layout; no new emails (e.g. "confirmed" or "cancelled") are added; those are a separate feature.
