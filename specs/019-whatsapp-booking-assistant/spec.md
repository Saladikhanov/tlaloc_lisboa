# Feature Specification: WhatsApp booking assistant

**Feature Branch**: `019-whatsapp-booking-assistant`

**Created**: 2026-12-09

**Status**: Draft

**Input**: User description: "WhatsApp booking assistant. Guests who already have a WhatsApp thread with the restaurant keep requesting reservations by writing one free-text message instead of using the website, so those bookings never enter the system and staff process them by hand. Build an automated assistant on the restaurant's WhatsApp Business number that turns those messages into normal reservations. Staff only confirm that there is a spot."

## Overview

Guests who booked once through the website keep using the restaurant's WhatsApp chat for later bookings, usually in one message ("hello, I want to book a table for 3 people for tomorrow"). Staff then collect the missing details by hand and the booking never reaches the back office, the calendar or the metrics.

This feature adds an assistant that answers on the restaurant's WhatsApp number. It understands the guest's message in Portuguese or English, asks only for what is missing, checks real availability, and creates a normal reservation that staff confirm with one tap. Anything it cannot handle goes to a person.

**Stage 1 scope**: free-text booking, read-back and confirmation by the guest, availability check, staff confirm or decline, confirmation message to the guest, handoff to staff, and a booking source shown in the back office.

**Out of scope for this stage**: reminders, guest cancellation or changes by reply, recognising returning guests, payments, answering general questions (opening hours, menu).

## Clarifications

### Session 2026-12-09

- Q: Where do staff read and answer a handed-over chat? → A: In the WhatsApp Business app on the same number, as today; the assistant pauses in a chat as soon as a staff member replies by hand.
- Q: After a staff member replies by hand, when does the assistant answer that guest again? → A: Once the chat has had no staff reply for 12 hours; a booking message after that gets an automatic answer.
- Q: Should the Decline message suggest other free times? → A: Yes, up to three nearby free times as buttons; tapping one reads the booking back and, on Yes, creates a new request for staff.
- Q: What happens if nobody answers a handoff for a long time? → A: Staff get one reminder alert after 2 hours; the guest hears nothing more automatically until a person replies.
- Q: How long is conversation text kept? → A: 30 days, then deleted automatically; the reservation stays under the normal reservation retention.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Book a table with one WhatsApp message (Priority: P1)

A guest writes to the restaurant's WhatsApp number in their own words, in Portuguese or English. The assistant works out the party size, date, time and name, asks one short question for anything missing, then reads the booking back with Yes and Change buttons. When the guest taps Yes, a reservation is created and waits for staff.

**Why this priority**: This is the whole point of the feature. Without it, WhatsApp bookings stay outside the system.

**Independent Test**: From a test phone, send "Hello, I want to book a table for 3 people for tomorrow at 8pm, name Ana". The assistant reads back the booking, the tester taps Yes, and a reservation with source "WhatsApp", status new, appears in the back office with the correct date, time, party size and name.

**Acceptance Scenarios**:

1. **Given** a message that contains party size, date, time and name, **When** the assistant receives it, **Then** it asks nothing further and reads the booking back with Yes and Change buttons.
2. **Given** a message missing the time, **When** the assistant receives it, **Then** it asks only for the time, in the guest's language, and then reads the booking back.
3. **Given** a read-back, **When** the guest taps Yes, **Then** a reservation is created with source "WhatsApp", the guest's WhatsApp number as the phone, and the guest is told the restaurant is checking the table.
4. **Given** a read-back, **When** the guest taps Change, **Then** the assistant asks what to change and reads back the updated booking.
5. **Given** a message written in Portuguese, **When** the assistant replies, **Then** every reply, including buttons, is in Portuguese; likewise for English.
6. **Given** the guest writes "tomorrow" or "sexta", **When** the assistant reads it back, **Then** the exact date is shown (for example "Saturday 12 Dec") computed in Lisbon time.
7. **Given** the guest gives no name, **When** the booking is read back, **Then** the assistant has asked for a name once before the read-back.

---

### User Story 2 - Staff confirm or decline with one tap (Priority: P1)

When a WhatsApp booking is created, staff are alerted through their existing channels with the details and a Confirm and a Decline button. On Confirm, the guest receives a confirmation in the same WhatsApp chat. On Decline, the guest is told the table is not available and offered nearby free times.

**Why this priority**: Staff keep control of capacity, and the guest gets a clear answer. It is what lets staff stop writing messages by hand.

**Independent Test**: Create a WhatsApp booking as in Story 1. Press Confirm in the staff alert: the reservation becomes confirmed and the test phone receives a confirmation message. Repeat and press Decline: the reservation becomes cancelled and the test phone receives a decline message.

**Acceptance Scenarios**:

1. **Given** a new WhatsApp reservation, **When** it is saved, **Then** staff receive the same kind of alert as for a website booking, marked with its source.
2. **Given** staff press Confirm, **When** the reservation is confirmed, **Then** the guest receives a confirmation in the same chat with date, time, party size and the restaurant name.
3. **Given** staff press Decline, **When** the reservation is cancelled, **Then** the guest receives a short message saying the table is not available, with up to three nearby free times as buttons and an invitation to write another time.
4. **Given** the booking was already confirmed or declined, **When** staff open the link again, **Then** they see its current state and no second message is sent to the guest.
5. **Given** the guest's WhatsApp reply window has closed before staff answer, **When** the answer is sent, **Then** the guest still receives it through an approved message format, or staff are told it could not be delivered.

---

### User Story 3 - Full slots and unavailable times (Priority: P2)

When the requested time cannot be booked, the guest is offered the nearest times that can, as tap buttons, instead of being refused.

**Why this priority**: Saves a back-and-forth with staff, but a basic version of Story 1 works without it.

**Independent Test**: Request a time that is full or outside opening hours. The assistant offers up to three nearby available times as buttons. Tapping one reads the booking back with that time.

**Acceptance Scenarios**:

1. **Given** the requested time is full, **When** the assistant checks, **Then** it offers up to three nearby available times on the same day, using the same availability rules as the website.
2. **Given** the restaurant is closed that day or the time is outside opening hours, **When** the assistant checks, **Then** it says so and offers the nearest open times.
3. **Given** no times are available that day, **When** the assistant checks, **Then** it says so and asks for another day.

---

### User Story 4 - Hand anything else to a person (Priority: P2)

If the message is not a booking request, is still unclear after two attempts, or needs a human (allergies, large groups or events, a complaint, "talk to someone"), the assistant tells the guest that a team member will reply, passes the chat to staff with a short note of why, and stays silent in that chat while staff handle it.

**Why this priority**: It keeps the assistant safe. Without it, wrong answers reach guests.

**Independent Test**: Send "Can I talk to someone about a birthday for 25 people?". The assistant replies that a team member will answer, staff receive an alert with the reason, and a following guest message gets no automatic reply.

**Acceptance Scenarios**:

1. **Given** a message the assistant cannot turn into a booking after two attempts, **When** the second attempt fails, **Then** the chat is handed to staff.
2. **Given** a party size above what the website accepts, **When** the assistant reads it, **Then** the chat is handed to staff.
3. **Given** a chat handed to staff, **When** the guest writes again before staff have replied, **Then** the assistant does not reply automatically.
4. **Given** the language-understanding service is unavailable or returns something unusable, **When** a guest writes, **Then** the chat is handed to staff and the guest is told a team member will reply, so no message is left unanswered.

---

### User Story 5 - See where bookings come from (Priority: P3)

Staff see a source (Website, WhatsApp or Staff) on every reservation in the back office, and can filter or tell at a glance which bookings came from WhatsApp.

**Why this priority**: Staff and the owner can measure the effect, but bookings work without it.

**Independent Test**: Make one website booking and one WhatsApp booking. The back office list and detail show "Website" and "WhatsApp" correctly. Existing reservations show "Website".

**Acceptance Scenarios**:

1. **Given** existing reservations created before this feature, **When** the owner opens the back office, **Then** they show source "Website".
2. **Given** a booking made through the assistant, **When** staff open the list or the detail, **Then** the source "WhatsApp" is visible without opening anything extra.

---

### Edge Cases

- The guest sends several messages quickly, or edits their message after sending: the assistant treats the conversation as one booking and does not create duplicates.
- The guest sends a voice note, image or location: the assistant asks for the booking in text, and hands over to staff after two attempts.
- The guest asks for a date in the past or more than a year ahead: the assistant says it cannot book that date and asks for another.
- The guest writes the date ambiguously ("the 5th", "next Friday") or the time ambiguously ("8"): the read-back shows the assistant's interpretation and the guest can correct it with Change.
- The guest taps Yes twice or taps a button from an old message: only one reservation is created for the same read-back.
- Staff are slow to confirm: the guest has already been told the restaurant is checking, and the booking stays new in the back office until staff act, exactly like a website booking.
- The guest writes in a third language: the assistant replies in English and, if the message cannot be understood, hands over to staff.
- The same guest sends a second booking request while one is waiting for staff: the assistant creates a second reservation only if the guest confirms it; it never overwrites the first.
- A handoff gets no staff reply: after 2 hours staff get one reminder alert; the guest is not messaged again automatically.
- The guest writes in the middle of the night: the assistant replies immediately; staff see the booking on the next shift as for any other booking.
- The booking guard used for the website (rate limits, abuse protection) applies equally: a number that sends too many requests is handed to staff rather than creating more reservations.
- Delivery to the guest fails (blocked number, unreachable): the reservation is still saved and staff are told the guest could not be reached.

## Requirements *(mandatory)*

### Functional Requirements

**Conversation**

- **FR-001**: The system MUST answer messages sent to the restaurant's WhatsApp number automatically, unless the chat has been handed to staff.
- **FR-002**: The system MUST understand a booking request written in free text in Portuguese or English and extract party size, date, time and guest name from it.
- **FR-003**: The system MUST reply in the language of the guest's message, including buttons and confirmations; if the language is neither Portuguese nor English, it MUST reply in English.
- **FR-004**: The system MUST ask only for the details that are missing, one short question at a time.
- **FR-005**: The system MUST read the full booking back (name, party size, date with weekday, time) with Yes and Change buttons before creating anything.
- **FR-006**: All dates and times MUST be interpreted in Lisbon time, and relative words such as "tomorrow" MUST resolve to an exact date shown in the read-back.
- **FR-007**: The language-understanding step MUST only extract booking details from the guest's text. It MUST NOT decide availability, confirm a booking, or answer questions.
- **FR-008**: The guest's phone number and WhatsApp profile name MUST NOT be sent to the language-understanding service; the phone number is attached to the booking by the system afterwards.

**Availability and booking**

- **FR-009**: The system MUST check the requested date and time with the same availability, opening-hours, closure and party-size rules as the website, on the server.
- **FR-010**: When the requested time is not available, the system MUST offer up to three nearby available times as buttons.
- **FR-011**: When the guest taps Yes, the system MUST save a reservation with status new, source "WhatsApp", the guest's WhatsApp number as phone, and the confirmed details, before sending any notification.
- **FR-012**: A reservation MUST NOT be created more than once for the same read-back, even if the guest taps Yes repeatedly or WhatsApp delivers the same message twice.
- **FR-013**: Website abuse protection (rate limits and blocklists) MUST also apply to bookings made through the assistant.

**Staff**

- **FR-014**: When a WhatsApp reservation is saved, staff MUST be alerted through the same channels and switches as for website bookings, and the alert MUST show the source.
- **FR-015**: Staff MUST be able to Confirm or Decline a WhatsApp reservation from the existing alert and confirmation page. Decline sets the reservation to cancelled.
- **FR-016**: On Confirm, the guest MUST receive a confirmation in the same WhatsApp chat. On Decline, the guest MUST receive a message that the table is not available, with up to three nearby free times as buttons and an invitation to write another time; tapping a time reads the booking back, and a guest Yes creates a new request for staff. Neither message is sent twice for the same decision.
- **FR-017**: If a message to the guest cannot be delivered, the reservation MUST stay saved and staff MUST be told.

**Handoff**

- **FR-018**: The system MUST hand the chat to staff when the message is not a booking request, when it is unclear after two attempts, when the message mentions allergies, a large group or event, a complaint, or asks for a person, and when the party size is above what the website accepts.
- **FR-019**: On handoff, the system MUST tell the guest that a team member will reply, alert staff with the reason and a short excerpt of the conversation, and MUST NOT reply automatically again in that chat while the handoff is open. The assistant stays paused in a chat from the moment a handoff is created, and for as long as a staff member has replied by hand in the WhatsApp Business app within the last 12 hours. It resumes automatically once the chat has had no staff reply for 12 hours.
- **FR-019a**: If a handoff has had no staff reply after 2 hours, the system MUST send staff one reminder alert for it. It MUST NOT send the guest any further automatic message about the handoff.
- **FR-020**: If the language-understanding service fails or returns unusable output, the system MUST hand the chat to staff instead of leaving the guest without an answer.
- **FR-021**: The language-understanding service MUST be replaceable by changing a setting, without changing the booking rules.

**Source and back office**

- **FR-022**: Every reservation MUST carry a source of Website, WhatsApp or Staff. Reservations that already exist MUST be treated as Website.
- **FR-023**: The back office (English only) MUST show the source on the reservation list and detail.
- **FR-024**: Messages the assistant sends to guests MUST be counted in the existing message usage figures for the WhatsApp channel, so the owner can still invoice the restaurant accurately.

**Privacy and data**

- **FR-025**: The system MUST store only what it needs: the booking itself and, for handoffs and troubleshooting, the text of the conversation.
- **FR-026**: Conversation text MUST be deleted automatically after 30 days. The reservation stays under the normal reservation retention.
- **FR-027**: The guest MUST be told at the start of the first automated reply that an automated assistant is answering and that a team member can take over on request.
- **FR-028**: The assistant MUST NOT send any marketing or unrelated message to the guest.

### Key Entities

- **WhatsApp conversation**: A guest's chat with the restaurant, identified by the guest's WhatsApp number. Holds the booking in progress (party size, date, time, name, language), the number of failed attempts, and whether it is automated or handed to staff.
- **Conversation message**: One incoming or outgoing message with its time, kept for 30 days for handoffs and troubleshooting.
- **Reservation**: The existing booking record, extended with a source (Website, WhatsApp, Staff).
- **Handoff**: A conversation passed to staff, with the reason, a short excerpt, and a state (open until a staff member replies by hand, then handled; the assistant stays paused until 12 hours after the last staff reply).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A guest who writes a complete booking request gets a read-back within 10 seconds, and can finish a booking in under 1 minute with 2 taps.
- **SC-002**: Staff need no typing to handle a normal WhatsApp booking: one tap to confirm or decline is enough in at least 90% of WhatsApp bookings.
- **SC-003**: In testing with at least 30 realistic booking messages in Portuguese and English, at least 90% produce a correct read-back on the first or second try, and none creates a reservation the guest did not confirm.
- **SC-004**: 100% of reservations created through WhatsApp appear in the back office with source "WhatsApp" and are counted in the calendar, metrics and availability like any other booking.
- **SC-005**: No guest message goes unanswered: every message gets either an automatic reply or a handoff notice within 30 seconds, including when the language-understanding service is down.
- **SC-006**: Within one month of launch, the owner can see what share of bookings came from WhatsApp.
- **SC-007**: No phone number or WhatsApp profile name is sent to the language-understanding service, verified by test.
- **SC-008**: Conversation text older than 30 days is no longer stored.

## Assumptions

- The restaurant's WhatsApp number is (or will be) registered with the official WhatsApp Business messaging service, and the owner accepts the per-message fee. The exact provider and how the number is migrated are decided in the plan.
- The existing outgoing WhatsApp integration is used for staff and guest notices today; whether the assistant reuses it or needs a different one is a planning decision.
- Staff keep using the WhatsApp Business app on the same number to read and answer handed-over chats. The number must therefore support the assistant and the app at the same time; how that is set up is decided in the plan.
- The guest's WhatsApp number becomes the reservation phone number. The email address is not required for WhatsApp bookings.
- The assistant uses the same party-size limit, opening hours, closures and slot rules as the website; larger groups go to staff.
- Staff Confirm and Decline reuse the existing confirmation flow (feature 005); Decline is new and sets the reservation to cancelled. Staff alert channels and their on/off switches (feature 003, 007) are reused.
- WhatsApp only allows free-form replies within a window after the guest's last message. Messages outside it use pre-approved message formats, which must be approved by WhatsApp before launch.
- The language-understanding service is a small, paid, swappable service. Its monthly cost at expected volume is small; the plan will state the estimate.
- Guests are informed in the first automated reply (FR-027). A longer privacy notice on the website is updated to mention WhatsApp bookings, and a legal review is the owner's responsibility.
- The admin back office stays English only; all guest messages are in Portuguese or English.
- This is Stage 1. Reminders, guest-initiated changes and cancellations, returning-guest recognition, general Q&A and payments are separate later features.
