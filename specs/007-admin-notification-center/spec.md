# Feature Specification: Admin notification center

**Feature Branch**: `007-admin-notification-center`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Admin notification center redo: a settings area in the admin where staff can enable or disable back-office (staff-facing) notifications per channel: Telegram, email and in-app. Stored centrally, immediate effect, shows whether each channel is configured, test notification per channel, defaults keep today's behaviour. Staff can also set, in the back office, which email address(es) receive the notification emails."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Turn staff alert channels on or off (Priority: P1)

A staff member opens the notification center in the admin, sees the three channels (Telegram, email, in-app) each with an on/off switch, and changes them. The change applies to everyone and takes effect for the very next new reservation.

**Why this priority**: Today the only way to stop or start Telegram and email alerts is to change server settings, which staff cannot do. This is the core value.

**Independent Test**: Turn Telegram off, make a booking, confirm no Telegram alert arrives while email and in-app alerts still do. Turn it back on and confirm the next booking alerts again.

**Acceptance Scenarios**:

1. **Given** all channels are on and configured, **When** staff turn Telegram off and a guest books, **Then** no Telegram alert is sent, the email alert and in-app alert still happen, and the booking is saved normally.
2. **Given** email alerts are off, **When** a guest with an email books, **Then** the guest still receives their own emails, and only the staff email is skipped.
3. **Given** a setting was changed on one device, **When** another staff member opens the admin on another device, **Then** they see the same state.
4. **Given** the in-app channel is off, **When** a new booking arrives, **Then** no banner, sound or desktop notification appears, but the reservation list still updates live.
5. **Given** no one has changed anything, **When** the feature is first released, **Then** behaviour is exactly as before (every configured channel alerts).
6. **Given** a staff member is not signed in, **When** they try to view or change the settings, **Then** access is refused.

---

### User Story 2 - See whether a channel works and test it (Priority: P1)

For each channel the center shows its state (on/off) and whether it is ready to work, with a plain explanation when it is not, and a "Send test" action that sends a clearly marked test alert and reports the result.

**Why this priority**: A switch that says "on" while nothing arrives is worse than no switch. Staff need to trust the channels.

**Independent Test**: With Telegram not configured, turn it on and see a clear "not set up" message; with it configured, press Send test and receive a marked test message in the group, and see "Sent".

**Acceptance Scenarios**:

1. **Given** a channel is turned on but not configured on the server, **When** staff view it, **Then** a clear message says what is missing in plain words (not secrets) and that alerts on this channel will not be delivered until it is set up.
2. **Given** a configured channel, **When** staff press Send test, **Then** a test alert clearly marked as a test is delivered and the page shows the result (sent, or failed with a short reason).
3. **Given** the in-app channel, **When** staff press Send test, **Then** the test banner, and sound or desktop notification if enabled, appear on that device, and the device's browser permission status for desktop notifications is shown with a way to allow it.
4. **Given** a test fails, **When** the result is shown, **Then** staff see a short reason and no secrets, and nothing else in the system changes.

---

### User Story 3 - Choose who receives the notification emails (Priority: P1)

In the email channel card, staff see which address(es) the staff alert emails go to and can add, change or remove them, without a developer or a redeploy. If none is set in the back office, the server's default address keeps being used.

**Why this priority**: Staff change over time (a new manager, a shared inbox). Today the address is a hidden server setting, so changing it needs a developer.

**Independent Test**: Set a new address, send the test email, and confirm it arrives there; book and confirm the alert email goes to the new address; remove it and confirm alerts return to the server default.

**Acceptance Scenarios**:

1. **Given** no address is saved in the back office, **When** staff open the email card, **Then** it says alerts go to the server default address (shown partly hidden) and offers to set their own.
2. **Given** staff enter one or more valid addresses and save, **When** the next booking arrives, **Then** the alert email goes to all of those addresses and not to the default.
3. **Given** an invalid or duplicate address is entered, **When** staff save, **Then** a clear message identifies the problem and nothing is saved.
4. **Given** staff remove all saved addresses, **When** the next booking arrives, **Then** alerts go to the server default again (if set), otherwise the card shows email as not ready.
5. **Given** a saved address, **When** staff press Send test, **Then** the test goes to the saved address(es) and the page says where it was sent.
6. **Given** a guest books with an email, **When** no staff address exists anywhere, **Then** the guest still receives their own emails.

---

### User Story 4 - Choose what the in-app alert does (Priority: P2)

Within the in-app channel, staff choose which in-app behaviours are on for everyone: banner, sound, and desktop notification. Each device still has to allow desktop notifications in its own browser.

**Why this priority**: These options exist today per browser; moving them to the shared settings makes the behaviour consistent, but the on/off switches in stories 1 and 2 matter more.

**Independent Test**: Turn sound off centrally, book, and confirm no device plays a sound while the banner still shows.

**Acceptance Scenarios**:

1. **Given** the in-app channel is on, **When** staff turn sound off, **Then** no device plays the alert sound for new bookings.
2. **Given** desktop notification is on centrally, **When** a device has not allowed notifications in its browser, **Then** that device shows its permission state and an action to allow, and other devices are unaffected.
3. **Given** existing per-browser sound/desktop choices, **When** the feature is first released, **Then** behaviour starts from the shared defaults, and the old per-browser choices no longer apply.

---

### Edge Cases

- All channels off: bookings are still saved and visible in the admin list; the page warns that no one will be alerted.
- A channel is on but not configured: it is reported as "not delivered" in the status and test, never as success.
- A setting is changed just as a booking arrives: the booking uses whichever state was saved when it was processed; no alert is sent twice or lost half-way.
- Two staff change settings at the same time: the last save wins and both see the final state on refresh.
- The staff Confirm link in the email and the Telegram alert keep working exactly as today whenever those channels are on.
- Saving fails (network or server): the switch returns to its saved state and a short message says it was not saved.
- Test notifications never create a reservation and never count as one.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The admin MUST have a notification center page, reachable from the admin navigation, showing the channels Telegram, email and in-app, each with an on/off control.
- **FR-002**: Channel settings MUST be stored centrally so every staff member and device sees and uses the same values.
- **FR-003**: A changed setting MUST apply to the next new reservation without redeploying or restarting.
- **FR-004**: Turning a channel off MUST stop only staff alerts on that channel. It MUST NOT affect saving the reservation, guest emails (received and confirmed), the staff Confirm link flow, or the live reservation list.
- **FR-005**: With no saved settings, every channel MUST behave as it does today (enabled where it is configured on the server).
- **FR-006**: For each channel the page MUST show whether it is configured and, if not, a plain-language explanation of what is missing, without revealing tokens or passwords; the server's default address, when used, is shown partly hidden.
- **FR-007**: For each channel the page MUST offer "Send test", send a clearly marked test alert, and show the outcome (sent or failed with a short reason).
- **FR-008**: The in-app channel MUST let staff turn on or off the banner, the sound and the desktop notification, shared by all staff; the browser permission for desktop notifications MUST remain per device, with its state shown and an action to allow it.
- **FR-009**: Settings MUST be organised per event type so more events can be added later; today there is one event, "new reservation".
- **FR-010**: The page MUST warn when every channel is off or when an enabled channel is not configured.
- **FR-011**: Only a signed-in staff session MUST be able to view or change settings and send tests; everyone else is refused.
- **FR-012**: Failed saves MUST leave the displayed state equal to the saved state and tell the user.
- **FR-013**: The page MUST follow the admin design system, work in the light and dark admin themes, and meet the same accessibility baseline as other admin pages (visible focus, status shown with text as well as colour).
- **FR-014**: Out of scope: WhatsApp, guest-facing notifications, message prices and usage counters, and changing tokens, passwords, the Telegram chat or the email sender settings from the page.
- **FR-015**: Staff MUST be able to set one or more recipient email addresses for the staff alert emails in the email card (up to 5), each validated, with duplicates refused, saved centrally and used for the next booking.
- **FR-016**: When no recipient is saved in the back office, the server's default staff address MUST be used; when neither exists, email MUST show as not ready, and guest emails MUST NOT be affected.
- **FR-017**: The email test MUST go to the effective recipients and the page MUST say where it was sent (addresses saved by staff in full, the server default partly hidden).

### Key Entities

- **Notification channel setting**: for each channel (Telegram, email, in-app) and event type, whether it is enabled; for in-app, also whether banner, sound and desktop are on; for email, the list of staff recipient addresses (optional).
- **Channel status**: whether the channel is configured on the server and the outcome of the latest test (not stored beyond the current view).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Staff can turn any channel off or on in under 10 seconds, without help from a developer.
- **SC-002**: After a change, 100% of the next bookings follow the new setting.
- **SC-003**: With a channel off, 0 staff alerts are sent on it, while 100% of bookings are saved and guest emails still go out.
- **SC-004**: Staff can tell in under 5 seconds whether each channel is on and ready.
- **SC-005**: A test alert reaches the channel, or shows a clear reason for failing, within 15 seconds.
- **SC-006**: On release, with no staff action, alert behaviour is unchanged for every configured channel.

## Assumptions

- Settings are global for the restaurant (one set), not per staff member.
- Channel credentials (Telegram bot and chat, email sender settings) stay as server settings; the page only reports whether they exist. The staff recipient address for email is the exception: it is set in the back office, with the server value as fallback.
- "Configured" for email means the sender settings are set and at least one staff recipient exists (saved in the back office or the server default); for Telegram it means the bot and the chat are set; for in-app it is always ready, with desktop notifications also needing browser permission on each device.
- The admin is in English only; no Portuguese needed on this page.
- The in-app options (banner colour theme) that exist today stay per browser for now; only on/off for banner, sound and desktop become shared.
- The staff email alert and the guest "received" email are sent together today; turning the staff email off must not stop the guest email.
- The first release only covers the "new reservation" event; staff alerts for confirmations or cancellations are a later addition.
