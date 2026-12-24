# Feature Specification: Restaurant closures

**Feature Branch**: `020-restaurant-closures`

**Created**: 2026-12-24

**Status**: Draft

**Input**: User description: "Restaurant closures: staff manage holiday and sudden closures in the back office; the website shows them in English and Portuguese, with a festive style for Christmas; bookings on closed days are refused and existing ones are listed; a single day can also be closed or reopened from the Telegram bot."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Staff plan a closure and the website follows (Priority: P1)

Staff add a closure in the back office with a first day, a last day and a reason. The website announces it, stops bookings on those days and shows the restaurant as closed while it lasts.

**Why this priority**: This is the core need. Today a holiday must be blocked one day at a time and the website says nothing about it.

**Independent Test**: Add a closure starting in a few days and check the home page, the closed days on the booking page and the open/closed status in both languages.

**Acceptance Scenarios**:

1. **Given** no closure exists, **When** staff add one for 24–27 December, **Then** those four days cannot be booked in either language.
2. **Given** a closure starts within its notice period, **When** a visitor opens the home page, **Then** a notice shows the reason and the dates.
3. **Given** today is inside a closure, **When** a visitor opens the home page, **Then** the status says closed and gives the next day the restaurant opens.
4. **Given** a visitor picks dates on the booking page, **When** they reach a closed day, **Then** it is disabled and the reason is available to them.
5. **Given** a closure has ended, **When** a visitor opens the site, **Then** no trace of its notice remains.
6. **Given** a closure exists, **When** staff edit or delete it, **Then** the website and booking availability follow the change.
7. **Given** a day is selected in the Calendar, **When** staff start a closure there, **Then** the form opens with that day as first and last day, and nothing is published until they save.

---

### User Story 2 - Close suddenly from the back office (Priority: P1)

Something goes wrong (power cut, broken kitchen, sick chef). Staff close today with one action and a confirmation, and can reopen the same way.

**Why this priority**: Guests booking or travelling to a closed restaurant is the most harmful case, and it needs to be fast.

**Independent Test**: Close today, check the website and try to book today; reopen and check that both return to normal.

**Acceptance Scenarios**:

1. **Given** the restaurant is open today, **When** staff use "Close today" and confirm, **Then** the site shows the closure at once and no booking for today is accepted.
2. **Given** bookings exist for today, **When** staff are asked to confirm, **Then** they see how many, and afterwards the list with names and phone numbers.
3. **Given** today was closed suddenly, **When** staff reopen, **Then** today returns to its normal hours and availability.

---

### User Story 3 - Close a day from Telegram (Priority: P2)

An authorised person sends `/close` to the restaurant's bot, picks one of the next 14 days and taps Confirm. `/open` reverses it.

**Why this priority**: Useful away from a computer, but the back office already covers the need.

**Independent Test**: Send both commands from an authorised and an unauthorised Telegram account.

**Acceptance Scenarios**:

1. **Given** an authorised person, **When** they send `/close`, **Then** the bot shows the next 14 days, today included, as buttons, leaving out days already closed.
2. **Given** that list, **When** they tap a day, **Then** the bot shows the date and the number of existing bookings, with Confirm and Cancel buttons, and nothing changes yet.
3. **Given** that summary, **When** they tap Confirm, **Then** the day is closed and the bot says so.
4. **Given** an unauthorised person, even a member of the staff group, **When** they send a command or tap a button, **Then** nothing changes.
5. **Given** days that can be reopened from Telegram, **When** an authorised person sends `/open`, taps one and confirms, **Then** that day reopens.
6. **Given** a day in a closure planned in the back office, **When** someone sends `/open`, **Then** that day is not offered.

---

### User Story 4 - Christmas gets a festive look (Priority: P2)

A Christmas and New Year closure is shown with a festive design, in the spirit of the printed door poster (restaurant mascot, tree, date blocks). Other reasons use a plain notice.

**Why this priority**: It adds character, but the plain notice already informs guests.

**Independent Test**: Create a Christmas closure and a summer closure and compare the two notices on a phone and a computer.

**Acceptance Scenarios**:

1. **Given** a Christmas and New Year closure in its notice period, **When** a visitor opens the site, **Then** the festive notice appears.
2. **Given** two Christmas ranges (24–27 December and 31 December–3 January), **When** both are announced, **Then** one notice lists both.
3. **Given** any other reason, **When** its notice appears, **Then** it uses the plain style.

---

### User Story 5 - Reuse a past closure (Priority: P3)

Staff copy an earlier closure, adjust the dates and save.

**Why this priority**: Saves a little typing a few times a year.

**Independent Test**: Copy last year's Easter closure, change the dates, save, and check the original is unchanged.

**Acceptance Scenarios**:

1. **Given** a past closure, **When** staff copy it, **Then** a new form is filled with its details, dates moved one year ahead, and nothing is published until they save.

### Edge Cases

- A closure crosses the new year (31 December to 3 January): it is one range, and all dates display correctly.
- New dates overlap an existing closure: saving is refused and the conflicting closure is named.
- "Close today" or a day button for a day that is already closed: the person is told, and nothing is duplicated.
- A guest has the booking page open when a closure is saved: their submission for a closed day is refused with a clear message in their language.
- The day after a closure is a normal weekly closed day: "opens again" names the first day actually open.
- A day button from an old message points to a past day: nothing changes and the person is asked to send the command again.
- A confirmation button is tapped twice, or more than 5 minutes later: the action happens at most once, and a late tap does nothing but say it expired.
- Telegram is unavailable or not configured: the back office works fully and the closure is saved.

## Requirements *(mandatory)*

### Functional Requirements

**Managing closures**

- **FR-001**: Staff MUST be able to create, edit and delete closures, each with a first day, last day (may be the same), reason, notice period and optional note.
- **FR-002**: Reasons MUST be: Christmas and New Year, Easter, summer holidays, public holiday, private event, sudden closure, other.
- **FR-003**: The notice period MUST default to 14 days before the first day and be adjustable per closure.
- **FR-004**: Staff MUST be able to copy a closure into a new, unsaved one.
- **FR-005**: The system MUST refuse a closure that overlaps another, or whose last day is before its first day.
- **FR-006**: The back office MUST list current and upcoming closures, and keep past ones available for copying.
- **FR-007**: The note MUST stay internal and never appear on the public site.

**Public site**

- **FR-008**: The home page (and no other) MUST show a notice from the start of the notice period until the closure ends, with text built from the reason and dates, in English and Portuguese.
- **FR-009**: During a closure the open/closed status MUST show closed and the next day the restaurant opens.
- **FR-010**: Closed days MUST NOT be bookable, and this MUST be enforced when a booking is submitted, not only in the date picker.
- **FR-011**: The site's machine-readable restaurant information MUST list current and announced closures.
- **FR-012**: Christmas and New Year closures MUST use a festive style and all others a plain one; both MUST be readable on phones and accessible.
- **FR-028**: While a Christmas closure is announced or running, every public page MUST show a short, decorative snowfall that never blocks input and is off for visitors who prefer reduced motion.
- **FR-013**: Announced ranges with the same reason whose notice periods overlap MUST appear in a single notice.

**Existing bookings**

- **FR-014**: Before saving and afterwards, staff MUST see the active bookings that fall on closed days.
- **FR-015**: The system MUST NOT cancel or change any booking, or message guests, because of a closure.

**Sudden closure and Telegram**

- **FR-016**: The back office MUST offer "Close today" and reopening, each with a confirmation.
- **FR-017**: The bot MUST accept `/close` and `/open` only from an explicit list of authorised Telegram users. `/close` MUST offer single days from the next 14, today included, and the bot MUST act only after that same user confirms within 5 minutes.
- **FR-025**: The bot MUST offer both commands in Telegram's command menu, with a short description, so nobody has to type them.
- **FR-018**: The system MUST reject messages that do not genuinely come from Telegram.
- **FR-019**: `/open` MUST offer only today's sudden closure and upcoming one-day closures made from Telegram.
- **FR-026**: A day closed from Telegram MUST be a sudden closure when it is today, and otherwise a closure with reason "other", announced at once.
- **FR-020**: Staff MUST get a Telegram message when a closure is added or removed, saying who did it, following the existing on/off setting for Telegram; a failed message MUST NOT block the change.

**Unchanged**

- **FR-021**: Existing per-day time-window blocks MUST keep working as they do now.
- **FR-022**: The back office Calendar MUST mark closure days differently from days with a time-window block, and show the closure's reason on the selected day.
- **FR-023**: A day is bookable only where neither a closure nor a time-window block applies; adding or removing one MUST NOT change the other.
- **FR-024**: Staff MUST be able to start a new closure from a selected Calendar day, with that day filled in as the first and last day, and open an existing closure from a day it covers to edit or delete it. The same rules apply as in the closures list.

### Key Entities

- **Closure**: a date range when the restaurant is shut; reason, notice period, internal note, who created it (back office or Telegram user) and when.
- **Authorised Telegram user**: a person allowed to close and reopen from the bot.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Staff can publish a two-week closure in under 1 minute, with one entry.
- **SC-002**: A sudden closure takes under 30 seconds from the back office or Telegram.
- **SC-003**: The website and booking availability reflect a change within 1 minute; the machine-readable information within 1 hour.
- **SC-004**: No booking is accepted for a closed day.
- **SC-005**: No unauthorised Telegram account can change anything.

## Assumptions

- Closures cover whole days. A sudden closure made during the day covers the rest of that day.
- Dates and "today" follow Lisbon time.
- The list of authorised Telegram users is set up by the developer; a screen for managing it is not part of this feature.
- Bot replies are in English, like the existing staff alerts.
- Any signed-in back-office user who can change opening hours can manage closures.
- The WhatsApp booking assistant (019) uses the same availability, so it will not offer closed days; no other change to it.
- **Out of scope**: special opening hours (such as closing early), automatic yearly repeats, closing several days at once or more than 14 days ahead from Telegram, automatic messages to guests.
