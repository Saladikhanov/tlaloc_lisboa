# Feature Specification: Admin access log, usage insights and health alerts

**Feature Branch**: `018-admin-access-log`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Master admin audit/access log for the back office: record every admin login (and failed attempts) with who, when, IP address, approximate location, device/browser, and also which admin features/pages are used and how often, so the master admin can view and filter these logs in the admin and understand usage patterns (who logs in, how often, from where, which features are used) to decide how to improve the platform. Visible only to the master admin role."

## Clarifications

### Session 2026-12-07

- Q: How should the approximate location be worked out from the IP? → A: From the location headers the hosting platform adds to each request (country, region, city); no IP is sent to any outside service and there is no cost. Shows "Unknown" where the headers are absent (e.g. local development).
- Q: How long should access-log entries be kept? → A: 12 months, then deleted automatically (all entry types, including failed attempts).
- Q: Several tabs or devices at once: one session or several? → A: One session per sign-in. A phone and a laptop are two sessions; tabs in the same browser share one login and count as one.
- Q: Language of the new screens? → A: English only, matching the existing admin.
- Q: When is a session shown as active? → A: Only with activity in the last 5 minutes; otherwise idle until it expires (8-hour login) or is signed out.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - See who signs in, when and from where (Priority: P1)

The master admin (the existing developer role) opens an "Access log" section of the back office and sees a newest-first list of every sign-in attempt: who (username), when, whether it succeeded or failed, IP address, approximate location (country and city), and device/browser. They can filter by person, outcome, and date range.

**Why this priority**: This is the core security and visibility need. It answers "who is using the back office, and from where" and also reveals suspicious attempts. It is useful on its own.

**Independent Test**: Sign in successfully, then fail a sign-in with a wrong password, as two different accounts. Open the Access log as the master admin. Both attempts appear with correct outcome, time, IP, location and device, and the filters narrow the list as expected.

**Acceptance Scenarios**:

1. **Given** a staff member signs in successfully, **When** the master admin opens the Access log, **Then** a "signed in" entry shows their username, time, IP, approximate location and device/browser.
2. **Given** someone enters a wrong password for an existing or unknown username, **When** the master admin views the log, **Then** a "failed" entry appears with the username that was typed, time, IP, location and device, and the password is never shown or stored.
3. **Given** the log has many entries, **When** the master admin filters by username, outcome or date range, **Then** only matching entries are shown.
4. **Given** the IP address cannot be located (private, local or unknown), **When** the entry is shown, **Then** location reads as "Unknown" and the entry is still recorded.

---

### User Story 2 - Understand which features are used and how often (Priority: P2)

The master admin opens a usage overview that shows, for a chosen period, how often each back-office area is used (for example Reservations, Menu, Notifications, Settings, Reports), how many distinct people used it, and trends over time. They can also see overall figures: sign-ins per day or week, active people, and busiest times, so they can decide what to improve, simplify or retire.

**Why this priority**: It delivers the stated goal of improving the platform, but depends on the same recording foundation as Story 1.

**Independent Test**: As two accounts, visit several different back-office areas a known number of times. Open the usage overview for today. Counts per area and per person match the visits made.

**Acceptance Scenarios**:

1. **Given** staff have opened various back-office areas, **When** the master admin opens the usage overview for a period, **Then** each area shows its visit count and number of distinct people, sorted most used first.
2. **Given** a period with no activity in an area, **When** the overview is shown, **Then** that area is listed with zero so unused areas are visible.
3. **Given** the master admin changes the period (today, 7 days, 30 days, custom), **When** it applies, **Then** all figures update to that period.
4. **Given** the overview is shown, **When** the master admin selects a person, **Then** they see that person's sign-in frequency, last seen, and the areas they use.

---

### User Story 3 - Review one person's activity trail (Priority: P3)

From the log, the master admin opens a single account to see its recent sessions and the areas visited in order, to investigate an unusual sign-in (for example from a new country) or to see how a particular user works.

**Why this priority**: A helpful drill-down, but Stories 1 and 2 already deliver the main value.

**Independent Test**: Open one account's trail after it has signed in and visited three areas. The sign-in and the three visits appear in time order.

**Acceptance Scenarios**:

1. **Given** an account with recorded activity, **When** the master admin opens its trail, **Then** sign-ins and area visits are listed in time order with IP and location.
2. **Given** an account signs in from a location never seen before for it, **When** the master admin views the log, **Then** the entry is visibly marked as a new location.

---

### User Story 4 - See sessions: who is online and how long they stay (Priority: P2)

The master admin opens a "Sessions" view listing each signed-in session: who, when it started, last activity, duration, how it ended (signed out, expired, or still active), plus IP, location and device. A "currently active" indicator shows who is in the back office right now. The usage overview also shows average session length and sessions per person per period.

**Why this priority**: Session length and frequency show how much the back office is relied on and when. It complements sign-in history and feature usage.

**Independent Test**: Sign in, browse two areas, wait, then sign out. The Sessions view shows one session with correct start, last activity, duration and "signed out". A second account left signed in shows as active.

**Acceptance Scenarios**:

1. **Given** a person is signed in and active, **When** the master admin opens Sessions, **Then** that session shows as active with its start time and last activity.
2. **Given** a person signs out, **When** the master admin views the session, **Then** it shows the end time, duration and outcome "signed out".
3. **Given** a session passes its expiry without sign-out, **When** viewed, **Then** it shows as "expired" with last activity as its effective end.
4. **Given** the master admin filters by person, status (active, ended) or date range, **When** applied, **Then** only matching sessions are listed.
5. **Given** a session in the list, **When** the master admin opens it, **Then** they see the areas visited in order during that session.

---

### User Story 5 - Get a private Telegram alert about suspicious access (Priority: P3)

The master admin receives a message from their own separate Telegram bot (not the staff alert bot) when something worth attention happens: a sign-in from a country never seen before for that account, a burst of failed attempts or a lock-out, or any sign-in to the master account itself. The message says who, when, IP, location and device.

**Why this priority**: It turns the log from something you check into something that warns you. It depends on the recording in Story 1.

**Independent Test**: Configure the master bot, sign in with a test account from a new country, and receive one message with the right details. Remove the configuration and confirm sign-in still works with no error.

**Acceptance Scenarios**:

1. **Given** a staff account signs in from a country never seen for it, **When** the sign-in succeeds, **Then** the master admin gets one Telegram message with username, time, IP, location and device.
2. **Given** repeated failed attempts reach the lock-out limit for an address or username, **When** the limit is hit, **Then** one alert is sent (not one per attempt).
3. **Given** the master account itself signs in, **When** it succeeds, **Then** the master admin gets a message.
4. **Given** the master bot is not configured or Telegram fails, **When** any of these events happen, **Then** the event is still logged and sign-in is unaffected.

---

### User Story 6 - Be told immediately when something breaks (Priority: P2)

The same master Telegram bot also acts as a health watch. When the platform hits a real problem that needs attention, the master admin gets a message right away: a guest reservation that fails to save, an unexpected server error on any public or back-office page or action, a database connection failure, or a notification channel (email, Telegram staff alert, WhatsApp) failing to deliver. The message says what failed, where, when, and how many times, and the Access log has a "Health" view listing recent problems.

**Why this priority**: A failed reservation is the worst thing that can happen to the restaurant (constitution IV), and today nobody knows until a guest complains. It reuses the same bot and log.

**Independent Test**: Force a reservation save to fail in a test environment. The master admin receives one Telegram message naming the problem and the Health view lists it. The guest sees the normal error, and nothing else changes.

**Acceptance Scenarios**:

1. **Given** a guest submits a reservation and saving it fails, **When** the failure happens, **Then** the master admin gets an alert marked as urgent, and the problem appears in the Health view.
2. **Given** an unexpected server error occurs on a page or API call, **When** it happens, **Then** an alert names the place (path or action) and the kind of error, without guest personal details.
3. **Given** the same problem repeats many times in a short period, **When** alerts are sent, **Then** the first is sent immediately and repeats are grouped into one follow-up with a count, so the chat is not flooded.
4. **Given** a staff or guest notification (email, WhatsApp, staff Telegram) fails to send, **When** the failure is detected, **Then** the master admin is alerted that the channel needs attention, while the reservation itself stays saved.
5. **Given** a staff member's back-office screen crashes or a save action fails with a server error, **When** it happens, **Then** the master admin is alerted with the area and username, and it appears in the Health view as a back-office problem.
6. **Given** a problem was fixed, **When** the master admin marks it as resolved in the Health view, **Then** it moves out of the open list and a new occurrence reopens it.
7. **Given** the master bot is not configured, **When** a problem occurs, **Then** it is still recorded in the Health view.

---

### Edge Cases

- A non-master staff member (regular admin) tries to open the Access log, its data, or any related endpoint: access is denied, and the section is not shown in navigation.
- Recording fails (database error): the sign-in or page the person is using must still work normally; a failure to log never blocks the back office.
- Repeated page refreshes or rapid navigation inside one area: counted as separate visits at most once per short window, so counts are not inflated by reloads or live-update polling.
- Automatic background requests (live reservation updates, theme or notification polling) are not counted as feature use.
- Many failed attempts from one IP (password guessing): each is logged, but the log stays readable (grouped or paginated) and storage does not grow without bound.
- Sign-in from behind a proxy or shared network: the real client IP is used when available; otherwise it is shown as unknown.
- Session expiry or sign-out: sign-out is recorded; an expired session is not logged as a new sign-in.
- Master admin (developer) sessions and activity are recorded, but hidden by default from the log, Sessions view and usage overview so figures reflect real staff use; a toggle includes them when needed.
- Very old entries beyond the retention period are removed automatically; the overview only covers retained data.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST record every successful back-office sign-in with username, timestamp, IP address, approximate location (country and city when determinable), and device/browser (browser, operating system, device type).
- **FR-002**: System MUST record every failed sign-in attempt (the lock-out case is FR-035) with the username entered, timestamp, IP address, approximate location and device/browser, and MUST NOT store or display any password.
- **FR-003**: System MUST record sign-outs.
- **FR-004**: System MUST record when a signed-in person opens a back-office area (page-level), attributed to their account and session, with timestamp.
- **FR-005**: System MUST NOT count automatic background requests (live updates, polling, asset loads) as feature use, and MUST NOT inflate counts for reloads within a short window.
- **FR-006**: System MUST provide an "Access log" section, visible and accessible only to the master admin (developer) role; every read of this data MUST be verified on the server, and other roles and signed-out visitors MUST be denied.
- **FR-007**: The Access log MUST list entries newest first, paginated, with filters by username, outcome (success, failed, sign-out), and date range.
- **FR-008**: System MUST provide a usage overview for a selectable period showing, per back-office area, visit count and distinct people, plus overall sign-ins over time, active people, and last-seen per person.
- **FR-009**: The usage overview MUST include areas with zero visits so unused features are visible.
- **FR-018**: System MUST record each signed-in session with start time, last activity time, end time and how it ended (signed out, expired), and show it in a Sessions view with duration, IP, location and device.
- **FR-023**: Each sign-in MUST create its own session; simultaneous sign-ins by one person on different devices are separate sessions, and tabs sharing one login are a single session.
- **FR-019**: System MUST show which sessions are currently active (activity in the last 5 minutes); otherwise shown as idle until it expires or is signed out.
- **FR-020**: Sessions view MUST be filterable by person, status (active, idle, ended, expired) and date range, and the usage overview MUST show average session duration and sessions per person for the period.
- **FR-021**: The master admin MUST be able to open a session to see its area visits in order.
- **FR-022**: The Access log, Sessions view and usage overview MUST exclude master admin (developer role) sign-ins, sessions and visits by default, so figures reflect regular staff only. Failed and blocked attempts against the master username are always shown (an attack on that account must be visible). The master admin MUST be able to switch a "Include master admin" option on, and it applies to filters, counts, averages and CSV export alike.
- **FR-024**: System MUST send the master admin a Telegram message through a dedicated master bot (separate bot and chat from the staff alert bot) for: a successful sign-in from a country not previously seen for that account, a failed-attempt lock-out being reached (one message per lock-out, not per attempt), and any successful sign-in to the master account.
- **FR-025**: Alert messages MUST be plain text (no formatting mode, because usernames are typed by anyone) and MUST contain username, time (Europe/Lisbon), IP, approximate location and device, and MUST NOT contain passwords or session tokens.
- **FR-026**: If the master bot is not configured or Telegram fails, the event MUST still be logged and sign-in MUST be unaffected; the failure is not shown to the person signing in.
- **FR-027**: System MUST record unexpected server errors from public and back-office pages and API calls, with time, place (path or action), error kind and a short message, and MUST NOT record request bodies, guest names, phone numbers, emails, passwords or tokens.
- **FR-033**: System MUST also alert on important back-office errors that the server handles itself or that happen in the staff member's browser: any admin API call that answers with a server error (5xx), and any uncaught screen error or unhandled failure in the back-office page. The alert names the area (tab or action) and the signed-in username (the last one affected), never page content or form data.
- **FR-034**: Reports sent from the browser MUST be accepted only from a signed-in session, validated, redacted and rate-limited per session so a broken screen cannot flood the log or the bot.
- **FR-028**: System MUST record and urgently alert when a guest reservation fails to save.
- **FR-029**: System MUST record and alert when a notification channel (email, WhatsApp, staff Telegram) fails to deliver, noting that the reservation itself is unaffected.
- **FR-030**: System MUST group repeats of the same problem: send the first alert immediately, then at most one follow-up with the count per 15 minutes while it continues.
- **FR-031**: The Access log MUST have a Health view listing recent problems (open and resolved) with counts, first and last time, and place; the master admin MUST be able to mark a problem resolved. This is the only change the master admin can make to log data.
- **FR-032**: Health recording and alerting MUST never cause or worsen the failure being reported (best-effort, short timeout, errors swallowed).
- **FR-035**: System MUST record sign-in attempts refused by the lock-out as "blocked" entries, limited to 5 per address per hour so an attack cannot flood the log.
- **FR-010**: The master admin MUST be able to open a single account's trail (its sign-ins, sessions and area visits in time order) as well as a single session's visits.
- **FR-011**: System MUST mark a sign-in from a country not previously seen for that account as a new location. The first recorded sign-in of an account is not flagged, because there is nothing to compare it with.
- **FR-012**: System MUST keep working normally if logging fails; a logging error never blocks sign-in or navigation.
- **FR-013**: System MUST automatically delete log entries older than the retention period (12 months), and entries older than that MUST NOT be shown or exported even before they are deleted.
- **FR-014**: The master admin MUST be able to export the filtered log as a file (CSV). Cells that start with `=`, `+`, `-`, `@` or a tab MUST be neutralised so a typed username cannot run as a spreadsheet formula.
- **FR-015**: All new interface text is English only, like the rest of the back office; the screens MUST follow the admin design system (light and dark themes) and be usable on mobile.
- **FR-016**: Access-log entries (sign-ins, sessions, visits) MUST be read-only in the interface: no one, including the master admin, can edit or delete them. The only exception is marking a health problem resolved (FR-031).
- **FR-017**: Storing IP and location is personal data of staff; the system MUST limit it to this log, never expose it to non-master roles or public pages, and the project's internal documentation MUST state what is stored, why, who can see it and how long it is kept.

### Key Entities

- **Sign-in event**: one authentication attempt. Attributes: username as entered, matched account (if any), outcome (success, failed, sign-out), time, IP, approximate location, device/browser.
- **Area visit**: one opening of a back-office area by a signed-in person. Attributes: account, area name, time, session reference.
- **Session**: a continuous signed-in period of one account, linking the sign-in event and its area visits. Attributes: start, last activity, end, end reason (signed out, expired), IP, location, device.
- **Health problem**: a recurring unexpected failure (server, back-office browser or API 5xx, reservation or notification) grouped by place and error kind. Attributes: first seen, last seen, count, severity (urgent for failed reservations, otherwise normal), status (open, resolved), short message.
- **Usage summary**: derived per-period figures (visits per area, distinct people, sign-ins over time, last seen per person). Not stored separately; computed from events.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of successful and failed sign-in attempts during a test run appear in the Access log with correct outcome, time, and IP.
- **SC-002**: The master admin can find all failed attempts for a given username in a given week in under 30 seconds using the filters.
- **SC-003**: The master admin can see the three most-used and three least-used back-office areas for the last 30 days within two clicks of opening the admin.
- **SC-004**: A non-master staff member is denied access to the Access log in 100% of attempts, and the section never appears in their navigation.
- **SC-005**: Turning logging on adds no noticeable delay to sign-in or page navigation for staff (no perceived slowdown).
- **SC-006**: Visit counts match actual manual visits within 5% in a controlled test of at least 50 visits (reloads and background updates excluded).
- **SC-008**: The master admin can tell who is currently in the back office, and the average session length for the last 30 days, within two clicks.
- **SC-009**: A sign-in from a new country reaches the master admin's Telegram within one minute, and a sign-in is never delayed or blocked by a failed alert.
- **SC-010**: When a reservation fails to save, the master admin is alerted within one minute, and 100% of such failures during a test appear in the Health view.
- **SC-011**: A problem that repeats 100 times in 10 minutes produces no more than 2 alerts in that period.
- **SC-007**: Entries older than the retention period are no longer visible within one day of expiring.

## Assumptions

- "Master admin" means the existing developer role; regular admins are the other role and cannot see this feature.
- Approximate location comes from the hosting platform's free request location headers (country, region, city), never precise coordinates, and no IP is sent to a third party. It is approximate (VPNs and mobile networks can show a nearby city). When headers are absent, such as in local development, it shows "Unknown".
- Retention is 12 months for all entry types.
- Usage tracking is at back-office area/page level, not individual button clicks or field input, and never records reservation or guest content.
- Public website visitors and guests are out of scope; only back-office staff activity is logged.
- Existing short-lived failed-login records used for rate limiting stay as they are; this log is a separate, longer-lived history.
- Master admin activity is still recorded (so it can be shown on request); it is only hidden by default.
- Forcibly ending another person's session from the log is out of scope (view only).
- Health watch covers errors the app itself sees. It does not detect the whole site being down or the hosting platform failing; an outside uptime monitor would be needed for that and is out of scope.
- Blocking sign-ins by location is out of scope for this version.
- Alerts go only to the master admin through their own separate Telegram bot, never through the staff alert bot or to staff. Staff never see or configure them.
- Export is CSV only.
