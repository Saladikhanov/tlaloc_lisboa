# Feature Specification: Single reservation flow

**Feature Branch**: `008-single-reservation-flow`

**Created**: 2026-12-06

**Status**: Draft

**Input**: User description: "Remove the unused reservation v1 flow and drop the 'v2' naming so there is only one reservation system. Keep the 4 legacy bookings as history, keep reward codes and old links working, destroy nothing in production, change nothing guests or staff see."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Everything keeps working, nothing visible changes (Priority: P1)

Guests book, staff get alerts and confirm, the admin lists and manages reservations, rewards work, and the notification center works, exactly as before. The only difference is that the old second system is gone.

**Why this priority**: This is a cleanup of a live restaurant system. The first duty is not breaking bookings.

**Independent Test**: Walk through the booking flow, staff alert, confirm page, guest emails, admin list, status changes, rewards and notification settings before and after, and compare.

**Acceptance Scenarios**:

1. **Given** the public booking form, **When** a guest books, **Then** availability, validation, saving, staff alerts (Telegram, email, in-app) and the guest "received" email behave as before.
2. **Given** a new reservation, **When** staff confirm it from the confirmation page or the admin, **Then** the guest confirmed email is sent once, as before.
3. **Given** the admin, **When** staff open reservations, today, calendar, metrics, rewards and notifications, **Then** every screen shows and works as before, with no version labels.
4. **Given** a returning guest who qualifies for a reward, **When** their confirmed visits are counted, **Then** the count and any reward code are unchanged from before the cleanup.

---

### User Story 2 - Old bookings and old links still work (Priority: P1)

The four legacy bookings stay visible as history, the 27 reward codes tied to them stay valid, and every link already sent (staff Confirm links in emails and Telegram messages, old public addresses) still lands somewhere correct.

**Why this priority**: Staff may still tap an old Confirm link, and reward codes are promises made to guests. Breaking either is a visible failure.

**Independent Test**: Open an old-style confirm link (both old path styles) for a legacy booking and for a current booking, open the old reserve address, and redeem a reward code that was issued for a legacy booking.

**Acceptance Scenarios**:

1. **Given** a legacy booking, **When** staff open the admin reservation list, **Then** it appears with the same name, date, time, guests, phone, email, notes, status and read state as before.
2. **Given** a reward code that points at a legacy booking, **When** staff look it up or redeem it, **Then** it works exactly as before.
3. **Given** an old Confirm link of either old style (the first-system style or the second-system style) for any booking, **When** staff open it, **Then** the normal confirmation page for that booking appears (or the usual invalid/expired/not-found state).
4. **Given** the old public reserve address that had "v2" in it, **When** anyone opens it, **Then** they land on the normal reserve page.
5. **Given** an old link to the previous confirm redirects, **When** opened, **Then** it lands on the confirmation page for that booking.

---

### User Story 3 - One reservation concept, and a safe rollout (Priority: P2)

Staff, developers and the project documents talk about "reservations" only: no first/second system, no version labels in admin screens, addresses, code names, scripts or docs. The rollout destroys nothing in production and can be verified.

**Why this priority**: It removes confusion and cost for future work, but it is secondary to not breaking anything.

**Independent Test**: Search the product code, admin screens and docs for the old version names; confirm the only remaining mentions are the intentional compatibility for old links. Run the data copy twice on a copy of production and compare counts.

**Acceptance Scenarios**:

1. **Given** the admin, **When** staff look at any screen, label or alert, **Then** no version is mentioned.
2. **Given** the project documents (design notes, project guide, constitution), **When** read, **Then** they describe a single reservation flow; the constitution principle that said the two systems coexist is amended with a version bump.
3. **Given** the legacy bookings are copied into the single reservations list, **When** the copy runs a second time, **Then** nothing is duplicated and the counts stay the same.
4. **Given** the rollout, **When** it finishes, **Then** the old legacy data store still exists unchanged, so it can be dropped later after a safe period.
5. **Given** the old request shape of the public booking endpoint (separate first and last name), **When** something still sends it, **Then** it gets a clear rejection and nothing is saved.

---

### Edge Cases

- A legacy booking has an occasion and notes: both are merged into the single notes field so nothing is lost.
- A legacy booking's name is first and last: it becomes one full name.
- A legacy booking has no archive state: it is copied as not archived.
- The copy is interrupted halfway and rerun: it completes without duplicates.
- A reward record carries an old version label: it keeps working and its label is no longer shown or required.
- Staff open a Confirm link for a legacy booking that is already confirmed, cancelled, or no-show: the usual friendly state appears.
- Two people use the old reserve address while the cleanup deploys: both land on the reserve page.
- Realtime alerts and the polling fallback no longer carry a version, and still announce new bookings exactly once.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST have a single reservation flow; the legacy first-system booking shape, store, admin screens, routes and types MUST be removed.
- **FR-002**: All four legacy bookings MUST be preserved as history in the single reservations list with their original identifiers; their full name MUST be first plus last name, occasion and notes MUST be merged into the notes field, and status, read state and dates MUST be preserved.
- **FR-003**: The copy MUST be safe to run more than once (no duplicates) and MUST be verified by comparing counts before and after.
- **FR-004**: All reward codes MUST keep working, including the 27 tied to legacy bookings, and returning-guest counts and reward eligibility MUST be unchanged.
- **FR-005**: Existing Confirm links of both old path styles, and the old confirm redirects, MUST keep opening the normal confirmation page for the right booking; the old "v2" public reserve address MUST redirect to the normal reserve page.
- **FR-006**: The booking form, availability, staff alerts, guest emails, confirmation page, admin list, status changes, rewards and the notification center MUST behave as before this change; no guest-visible text or design changes.
- **FR-007**: Names, addresses, admin tabs, labels, realtime events, scripts, project documents, the project guide and the constitution MUST NOT mention the old version names, except the deliberate compatibility for old links.
- **FR-008**: The version label on realtime events and reward records MUST be removed from new data; existing records that carry it MUST continue to work.
- **FR-009**: The legacy data store MUST NOT be dropped or emptied by this feature; it stays in place, unused, for a later cleanup.
- **FR-010**: The old request shape of the public booking endpoint MUST be rejected with a clear error without saving anything.
- **FR-011**: The constitution principle stating that the two reservation systems coexist MUST be amended to a single flow, with a version bump and amended date.
- **FR-012**: No existing production data other than the additive copy of the legacy bookings MUST be changed.

### Key Entities

- **Reservation**: the single booking record: full name, phone, optional email, date, time, guests, notes, language, status, read state, test flag, archive state, guest-email-sent marker.
- **Legacy booking (history)**: one of the four old first-system bookings, now carried in the single Reservation list with the same identifier.
- **Reward code**: ties a returning guest to a reservation; its link to the originating or redeeming reservation keeps working.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: After the change, 100% of existing reservations (all current ones plus the 4 legacy ones) appear in the admin with the same details and status as before.
- **SC-002**: All 27 reward codes tied to legacy bookings, and every other reward code, remain valid and redeemable; reward counts for returning guests are unchanged.
- **SC-003**: 100% of previously issued Confirm links and the old reserve address still reach the correct page.
- **SC-004**: Booking, alert, confirmation and guest-email flows pass the same walkthrough as before the change with no differences.
- **SC-005**: Zero mentions of the old version names in admin screens, project documents and the constitution; in the code only the deliberate old-link compatibility remains.
- **SC-006**: Running the data copy twice yields exactly 4 copied bookings and no duplicates, and no production row is removed or altered.

## Assumptions

- Production holds 4 legacy bookings (31 Mar to 16 Apr 2026), 297 current ones and 27 reward codes tied to legacy bookings, as counted on 2026-12-06.
- The legacy bookings are all in the past; their value is as history and for reward counts.
- The current reservations table keeps its name and is simply what the code calls "reservations"; the legacy table is left in place unused and dropped in a later, separate step after a safe period.
- Tokens in already-sent Confirm links stay valid under the same signing rules and 24 hour expiry; this feature does not extend them.
- The constitution at that time is version 1.3.1 (Telegram amendment); this feature bumps it again.
- Guest-facing translations stay as they are; no new text is needed.
