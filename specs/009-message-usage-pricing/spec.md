# Feature Specification: Message usage and pricing

**Feature Branch**: `009-message-usage-pricing`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Message consumption and pricing in the admin back office: staff see how many messages the platform sent per channel (email, Telegram, WhatsApp) over time, set a unit price per channel, and get a monthly summary of the base platform fee (100 EUR) plus message costs, so the owner can invoice the restaurant."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See how many messages were sent this period (Priority: P1)

Any signed-in admin (the restaurant's staff or owner) opens a new **Usage** tab in the back office and sees, for the current billing period, how many messages the platform actually sent on each channel: email, Telegram and WhatsApp. Each channel is split into guest messages (booking received and booking confirmed), staff alerts and tests. Test messages are listed on their own line and are not part of the billable count.

**Why this priority**: Without counts there is nothing to price. This alone answers "how much did the platform send?" and works with every price at zero.

**Independent Test**: Make a booking and confirm it. Open Usage: the current period shows the staff alert(s) sent for the booking and the guest confirmation email, each counted once. Press "Send test" in the notification center: the test count goes up, the billable count does not.

**Acceptance Scenarios**:

1. **Given** a guest books with an email and staff alerts are on, **When** the messages go out, **Then** Usage shows one staff alert per channel that sent successfully, and the guest confirmation email is counted when staff confirm.
2. **Given** a channel is switched off or fails to send, **When** a booking is made, **Then** nothing is counted for that channel.
3. **Given** a staff test message is sent, or a booking is made under the name "Test" and confirmed, **When** the owner opens Usage, **Then** everything they triggered appears under tests and is excluded from the billable total.
4. **Given** WhatsApp is not set up, **When** the owner opens Usage, **Then** WhatsApp shows 0 and the page does not report an error.

---

### User Story 2 - Developer sets prices; everyone sees the total to invoice (Priority: P1)

The platform developer (a separate developer login) sets a price per message for each channel (email, Telegram, WhatsApp), the base platform fee (default 100 EUR) and the billing day (default the 22nd). The Usage tab shows, for the billing period: base fee, then each channel as count × price, then the total to invoice. The restaurant's normal admin sees the same figures read-only and cannot change prices, the fee or the billing day.

**Why this priority**: This is the reason for the feature: turning counts into the amount to invoice, with the commercial terms controlled by the developer only.

**Independent Test**: Log in as developer, set the email price to 0.01 EUR, send known messages, and check that the period shows base fee + count × price and that the total matches a hand calculation. Log in as the normal admin: same figures, no editing controls, and a direct call to change a price is refused.

**Acceptance Scenarios**:

1. **Given** base fee 100 EUR, email price 0.01 EUR and 200 billable emails, **When** anyone views the period, **Then** email shows 2.00 EUR and the total is 102.00 EUR.
2. **Given** all message prices are 0, **When** viewed, **Then** the total equals the base fee.
3. **Given** the developer changes a price mid-period, **When** the period is viewed, **Then** messages sent before the change keep the old price and later messages use the new one.
4. **Given** a price is empty, negative or not a number, **When** the developer saves, **Then** it is rejected with a clear message and nothing changes.
5. **Given** a normal admin is signed in, **When** they open Usage, **Then** no price, fee or billing-day controls are shown, and a direct request to change them is refused.
6. **Given** the developer turns off "Add message costs to the total", **When** anyone views a period, **Then** counts and per-channel costs are still shown but marked as not charged, and the total equals the base fee only. Turning it on again adds them back.
7. **Given** the billing day is the 22nd and today is 10 December, **When** the Usage tab opens, **Then** the current period is 22 Nov to 21 Dec and the total covers messages sent in that window.
8. **Given** the base fee is 100.00 EUR and the covered costs are Vercel Pro 22.00 per month, Supabase Pro 25.00 per month, the domain 35.00 per year and Resend 20.00 per month, **When** any admin opens the invoice card, **Then** they can see what the base fee covers: each cost with its monthly amount (the domain as 2.92 per month), their total of 69.92, and the remainder of 30.08 shown as maintenance, updates and support, adding up to the base fee.
9. **Given** the developer has finished testing, **When** they choose "Reset usage" and confirm, **Then** every recorded message is deleted, all periods show zero counts with the base fee only, prices, base fee and billing day are unchanged, and the owner starts from a clean state. A normal admin cannot do this, by screen or direct request, and cancelling the confirmation deletes nothing.

---

### User Story 3 - Look at previous periods (Priority: P2)

Any admin picks an earlier billing period and sees the same summary as it was then, so past invoices can be checked or re-issued.

**Why this priority**: Invoicing happens after the period ends; the current-period view alone is not enough, but it works without this.

**Independent Test**: With messages recorded in two different periods, switch between them and check that each shows only its own counts and prices.

**Acceptance Scenarios**:

1. **Given** messages exist in the previous period, **When** an admin selects it, **Then** the summary shows that period's counts, prices and total.
2. **Given** a period with no messages, **When** selected, **Then** it shows zero counts and a total equal to the base fee.
3. **Given** prices were changed after a period ended, **When** that period is viewed, **Then** its message costs do not change.

---

### User Story 4 - Mark invoices as paid and see what is still owed (Priority: P2)

The developer can mark a finished billing period as paid (with an optional note) and undo it. Every admin sees, for each period, whether it is paid, unpaid or still running, and a notice at the top showing the total still owed from earlier periods. The developer can also say from which period billing began, so periods before any message was sent (base fee only) can be tracked and marked paid.

**Why this priority**: the owner may pay late; without this the developer has to track what is still owed outside the app. It does not block seeing usage and totals.

**Independent Test**: set billing to begin with the previous period, confirm the notice shows the base fee as owed, mark the period paid as developer, and confirm the notice disappears and the period shows "Paid" with the date. As a normal admin, no mark-as-paid control exists and a direct request is refused.

**Acceptance Scenarios**:

1. **Given** a finished period with a total of 100.00 EUR that is not marked paid, **When** anyone opens Usage, **Then** a notice shows 100.00 EUR still owed and names the period, and the period is labelled unpaid.
2. **Given** that period, **When** the developer marks it paid, **Then** it shows "Paid" with the date, the amount at that moment and the note, and the notice no longer counts it.
3. **Given** a paid period, **When** prices change later, **Then** the recorded paid amount does not change.
4. **Given** a paid period, **When** the developer marks it unpaid, **Then** it counts as owed again.
5. **Given** the period is still running, **When** viewed, **Then** it is labelled "in progress" and cannot be marked paid.
6. **Given** a normal admin, **When** they open Usage, **Then** they see paid or unpaid status and the owed notice but no control to change it, and a direct request to change it is refused.
7. **Given** billing is set to begin with the previous period and no messages were sent in it, **When** anyone opens Usage, **Then** that period appears in the list with the base fee as its total.

---

### Edge Cases

- A staff email goes to several recipients: each recipient counts as one message, because that is how the sending services bill.
- A send fails after the booking is saved: the booking is unaffected and nothing is counted.
- Recording a count must never delay or break a booking, a confirmation or a notification (best effort, like the notifications themselves).
- Messages sent around midnight on a billing-day boundary count in the period of the restaurant's local time (Lisbon).
- A billing day of 29-31 would not exist in every month, so the billing day is limited to 1-28.
- Resetting usage deletes message records only; paid markers, extra charges and the billing start stay.
- A paid marker for a period stays even if its total later changes (for example a new base fee); the notice only counts periods that are not marked paid.
- A normal admin's session from before this feature keeps working and is treated as a normal admin.
- Before this feature ships nothing was counted, so earlier periods show no data; this is stated on the page, not hidden.
- The same message is never counted twice, for example when a confirmation email is claimed once but a request is retried.
- Periods before the first recorded message show the base fee only with a clear "no data" note.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST record one entry for every message that was actually sent successfully, with channel (email, Telegram, WhatsApp), kind (guest booking received, guest booking confirmed, staff alert, test), number of recipients and the time sent. Nothing is recorded for messages that were skipped, switched off or failed.
- **FR-002**: Recording MUST NOT change what is sent or delay or break the booking, confirmation or alert; if recording fails, the message is still sent and the problem is only logged.
- **FR-003**: The back office MUST have a **Usage** tab showing, for a chosen billing period, the number of billable messages per channel and kind. Tests MUST be shown separately and excluded from totals and costs.
- **FR-004**: The developer MUST be able to set a price per message for each of the three channels, in euros, with up to four decimals. The default is 0 and prices MUST NOT be negative.
- **FR-005**: The developer MUST be able to set the base platform fee per billing period in euros (default 100) and the billing day of the month (default 22, allowed 1-28).
- **FR-006**: The price in force when a message is sent MUST be kept with that message, so changing a price never alters earlier messages, in this or past periods.
- **FR-007**: For each billing period the Usage tab MUST show the base fee, then, for each channel that sent at least one message, the count, the unit price(s) used and the cost (channels with no messages are left out of the invoice lines), then the total to invoice (base fee plus message costs).
- **FR-008**: Admins MUST be able to select any billing period, defaulting to the current one. A period starts at midnight Lisbon time on the billing day and ends just before the same day of the next month, and is labelled by its dates (for example "22 Nov - 21 Dec 2026").
- **FR-009**: Each recipient of a staff email counts as one message; a guest email counts as one. A WhatsApp send to the guest and one to staff are two messages.
- **FR-010**: A channel that is not configured MUST show 0 and a short "not set up" note instead of an error.
- **FR-011**: Existing notification behaviour, on/off switches, texts and the notification center MUST NOT change.
- **FR-012**: The Usage tab MUST be visible to every signed-in admin (read-only for normal admins), like the other tabs. It is English only.
- **FR-013**: The page MUST state clearly that counts start from the day this feature was released.
- **FR-014**: Costs are the counted messages multiplied by the prices the developer entered. The page presents them as the amounts to invoice and does not label them as estimates.
- **FR-015**: There MUST be two roles: normal admin and developer. Only the developer may change prices, the base fee and the billing day. This MUST be enforced on the server, not only by hiding controls. The developer also has every normal admin ability.
- **FR-018**: Messages triggered by test traffic MUST be recorded as tests, never billed: the "Send test" buttons in the notification center, and any booking made under the name "Test" (the existing test-booking convention), including its staff alerts, guest emails and later confirmation.
- **FR-019**: The developer MUST be able to mark a finished billing period as paid (optional note) and mark it unpaid again. The paid mark MUST keep the total as it was when marked, the date and the note. A running period cannot be marked paid. Enforced on the server for the developer role only.
- **FR-020**: Every admin MUST see each period's status (paid, unpaid, in progress) and a notice with the total still owed from finished, unpaid periods, naming them.
- **FR-021**: The developer MUST be able to set the period from which billing began (a period start date). Periods from that one up to the current one are listed even when no message was sent, with the base fee as their total. Without it, the list starts at the first period with a recorded message.
- **FR-022**: The developer MUST be able to switch "Add message costs to the total" on or off (default on). When off, message counts and per-channel costs are still shown but marked as not charged, and the total to invoice is the base fee only. Applies to every period as currently set, like the base fee. Enforced on the server for the developer role only.
- **FR-023**: The invoice MUST show, for every admin, what the base fee covers: a list of cost lines (name, a short plain-words explanation of what it is for, amount, per month or per year), each converted to a monthly amount, their total, and the remainder up to the base fee labelled "Maintenance, updates and support" (not shown when the costs reach or exceed the base fee). The developer MUST be able to edit the lines (up to 8; name up to 60 characters; explanation up to 140 characters; amount 0 to 10000.00 EUR; per month or per year). Defaults: Vercel Pro 22.00 per month (keeps the site and back office online), Supabase Pro 25.00 per month (the database with backups), Domain 35.00 per year (the website address), Resend email 0.00 per month (sends reservation emails; the free plan covers up to 3,000 emails a month); the remainder line explains itself as fixes, updates and help. The lines are informational; the amount invoiced is still the base fee.
- **FR-024**: The developer MUST be able to schedule one base fee change: a new base fee and the first billing period it applies to (a period start date for the billing day, later than the current period). Periods starting on or after that date use the new fee; earlier periods keep the fee that applied to them. Every admin MUST see the upcoming change ("From 22 Jun 2028 the base fee is 70.00") in the invoice card, and each period's invoice shows the fee that applies to it, including the "What the base fee covers" remainder. Paid periods keep their paid amount. The developer can clear the schedule. Enforced on the server for the developer role only; invalid input saves nothing.
- **FR-025**: The developer MUST be able to track the one-off setup price being paid off through the monthly fee: a setup price, the part of each period's base fee that goes toward it, and the period it starts counting from (a period start date). Each period from the start date that is marked paid reduces the balance by that part (never below zero); a period that is running or unpaid does not count, and marking it unpaid again puts the amount back. The "paid off by" date assumes the remaining periods are paid on time and moves one period later for each finished, unpaid period. Every admin (including the restaurant owner) sees, read-only, the setup price, amount paid so far, balance left and the period by which it will be paid off, so they can watch the balance go down as each monthly fee is paid; only the developer can change it. This does not change any invoice total (the part is carved out of the base fee). While the setup is not paid off, each period from the start period shows a "Platform setup" line in "What the base fee covers" with that period's part (the last period only the amount still left), counted with the other lines before the maintenance remainder. All three values or none; the price 0.01 to 100000.00 EUR and the monthly part 0.01 to 10000.00 EUR (up to 2 decimals, the part not above the price); the start is a period start for the billing day. The developer can clear it. Editing is enforced on the server for the developer role only; invalid input saves nothing.
- **FR-026**: The developer MUST be able to add one-off extra charges to a billing period (for example a new feature): a name (1 to 60 characters), an amount (0.01 to 100000.00 EUR, up to 2 decimals) and an optional note (up to 140 characters), up to 20 per period, for a period that has started. Every admin sees each extra charge as a line under the base fee in that period's invoice, included in the total, in the "still owed" notice and in the paid amount snapshot. Extra charges are not affected by the "Add message costs" switch and do not change the base fee or the setup balance. The developer can remove an extra charge, but neither add nor remove is allowed while the period is marked paid (mark it unpaid first), so a paid invoice never changes. Resetting usage does not delete extra charges. Enforced on the server for the developer role only; invalid input saves nothing.
- **FR-027**: Emails MUST have a free allowance per billing period (default 3,000, matching the email provider's free plan; 0 to 1,000,000, whole numbers) that the developer can change. Within a period, the first emails up to the allowance (counted per recipient, in the order they were sent, tests excluded) cost nothing; only emails beyond it are charged at the email price. The invoice and the messages table show how many emails were free, and every admin sees how many of the free emails are used in the period ("90 of 3,000 free emails used"). This is the platform's own count; the email provider's dashboard is the authoritative figure (its own month and daily limit of 100 emails a day can differ). Telegram and WhatsApp have no allowance. Enforced on the server for the developer role only; an invalid value saves nothing.
- **FR-028**: The developer MUST be able to enter a starting email count: the number of emails already sent before tracking began (0 to 1,000,000, whole) and the billing period it belongs to (a period start date). In that period only, those emails count as used against the free allowance, so the allowance left for the platform's own count is smaller and every admin sees "70 of 3,000 free emails used" from the start. Both values or none. The starting count is a record only: it never creates a charge by itself, and it does not change other periods. Enforced on the server for the developer role only; invalid input saves nothing.
- **FR-029**: Under "What the base fee covers", every admin MUST see a segmented bar showing how the base fee splits into its parts (the cost lines, the platform setup line and the maintenance remainder), each segment's width proportional to its monthly amount, with a matching colour swatch on each list row so the list (name and amount) is the legend and the table view. A part at zero draws nothing; more than six parts fold the tail into one neutral "Other" segment. The bar has a text alternative naming every part with its amount and share, colours are never the only identifier (names and amounts are always in the list), and it works in the light and the dark admin theme.
- **FR-030**: The period card MUST be called "Monthly summary" (not "To invoice"), because it backs up the invoice the developer issues from their own invoicing system and is not itself a legal invoice. Every admin MUST be able to print it or save it as a PDF with a "Print or save as PDF" action: the printout contains only that card (the lines, total, paid status, what the base fee covers) on a white page in dark ink in either admin theme, without buttons, forms or navigation, headed by the issuer name (when set), the title "Monthly summary", the period and the date it was printed, and ending with a footer note (when set). The developer can set two optional texts in the Pricing card: the issuer name (up to 80 characters) and the footer note (up to 200 characters, for example a VAT remark). Both are empty by default and are never filled in by the platform; an empty text is not printed. Editing is enforced on the server for the developer role only; too long a text saves nothing.
- **FR-017**: The developer MUST be able to reset usage: delete all recorded messages (every period) after an explicit confirmation that states how many records will be deleted and that it cannot be undone. Prices, base fee, billing day and accounts are not touched. This MUST be enforced on the server for the developer role only, and a request without the confirmation MUST delete nothing.
- **FR-016**: The developer account MUST be created from server configuration (not from the web), its password MUST never be stored in plain text or committed, and existing admin accounts and sessions MUST keep working as normal admins.

### Key Entities

- **Message record**: one successful send. Channel, kind, recipient count, price per message in force at send time, and when it was sent. Contains no guest names, addresses, phone numbers or message text.
- **Pricing settings**: the base fee per billing period (with an optional scheduled change: a new fee from a later period start), the billing day and the price per message for each channel. Price changes apply from the moment they are saved; the fee and billing day apply to every period as currently saved.
- **Extra charge**: a one-off line on one billing period (name, amount, optional note), added by the developer.
- **Setup balance**: optional settings on the pricing row (setup price, monthly part, start period); the balance is derived from finished periods, not stored per month.
- **Invoice record**: one per billing period that the developer marked paid: the period, when, the total at that moment and an optional note.
- **Admin role**: normal admin or developer, attached to each admin account.
- **Period summary**: derived, not stored. Counts and costs per channel and kind for one billing period plus the total.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After a booking is confirmed, the owner sees the matching messages in Usage within one minute of opening or refreshing the tab.
- **SC-002**: For a period with known test traffic, the shown counts equal the real number of successful sends in 100% of the checked cases, with no double counts.
- **SC-003**: Any admin can read the total to invoice for the current or any past period in under 30 seconds from opening the back office.
- **SC-008**: Any admin sees the total still owed within 5 seconds of opening Usage, and after the developer marks a period paid it no longer counts, with no other figure changing.
- **SC-007**: A normal admin cannot change prices, the fee or the billing day by any means (screen or direct request): 100% of attempts are refused.
- **SC-004**: Changing a price never changes the total of any message already sent (verified by a before/after check on a past period).
- **SC-005**: Bookings, confirmations and alerts behave exactly as before, with no added visible delay for guests or staff.
- **SC-006**: No guest personal data appears in the usage records or the Usage tab.

## Assumptions

- **Billing model**: a single flat price per message per channel. Different rates per message type (for example WhatsApp conversation categories) are out of scope and can be added later.
- **Currency**: euros only. The base fee is a settings value, not a recorded payment.
- **Counting unit**: per recipient for staff emails; the guest confirmation email counts once; Telegram counts once per alert message to the staff group; WhatsApp counts once per message sent.
- **Test messages** are recorded so they can be shown, but never billed.
- **No back-fill**: sends before release are unknown and are not estimated.
- **Time zone**: billing periods follow Europe/Lisbon, as the rest of the back office does.
- **Who sees what**: every signed-in admin sees usage, prices and totals; only the developer role edits them. Today there is only one kind of admin, so this feature introduces the developer role.
- **Billing day**: "22 each month" is read as the day a billing period starts, so a period runs from the 22nd to the 21st of the next month. The fee and billing day are single current values; changing them re-cuts and re-prices the base line of past periods (message costs stay fixed).
- **WhatsApp**: the sending itself is not part of this feature; its counter starts working when WhatsApp sending is enabled and uses the same recording.
- **Reset**: deletes the records permanently (no backup and no log of the reset); it is meant for clearing test traffic before handing over to the restaurant, and is never offered to normal admins.
- **Paid marker**: a manual record by the developer; the app does not take payments or send invoices.
- **Out of scope**: generating invoices, taking payments, exports or PDFs, per-guest or per-booking breakdowns, changing guest-visible text or design, alerts on spending limits.
