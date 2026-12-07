# Feature Specification: Unit test setup

**Feature Branch**: `017-fix-email-table` (spec directory `011-unit-test-setup`; no separate branch)

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Unit test setup for tlaloc: add Vitest (node environment, `@` alias to `src`, `tests/unit/**/*.test.ts`), npm scripts `test` and `test:changed`, and one starter test file per pure `src/lib` module, starting with the modules that have no database access. Modules that touch Prisma (`*-store.ts`) are out of scope for now. No production behavior changes."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Run the whole unit suite with one command (Priority: P1)

A developer finishes a change to business rules and wants to know whether anything broke. They run one command and get a clear pass/fail report in seconds, with no database, no network, no environment variables and no running server.

**Why this priority**: This is the foundation. The project has no automated tests today; without a runnable suite nothing else in this feature has value.

**Independent Test**: On a fresh checkout after installing dependencies, run the test command. It finishes with a pass/fail summary and exits non-zero when any test fails.

**Acceptance Scenarios**:

1. **Given** a fresh checkout with dependencies installed and no `.env`, **When** the developer runs the test command, **Then** all unit tests run and report pass/fail without contacting any database or external service.
2. **Given** a deliberately broken business rule, **When** the developer runs the test command, **Then** at least one test fails and the command exits non-zero.
3. **Given** a test file under `tests/unit/`, **When** it imports from `@/lib/...`, **Then** the import resolves the same way it does in the app.

---

### User Story 2 - Run only the tests affected by my changes (Priority: P1)

A developer has edited one or two modules and wants fast feedback. They run a second command that runs only the tests that depend on the files they changed.

**Why this priority**: Requested directly by the owner; it keeps the loop fast as the suite grows.

**Independent Test**: Change one module's source file, run the changed-only command, and confirm only that module's test file runs; with no changes, nothing runs and the command still succeeds.

**Acceptance Scenarios**:

1. **Given** uncommitted changes to one `src/lib` module that has a test, **When** the developer runs the changed-only command, **Then** only the tests that import that module run.
2. **Given** no uncommitted changes, **When** the developer runs the changed-only command, **Then** it finishes successfully without running tests.
3. **Given** a change to a file no test imports, **When** the developer runs the changed-only command, **Then** it finishes successfully without running tests.

---

### User Story 3 - Starter tests protect the pure business rules (Priority: P2)

Each business-rule module that can be tested without a database has its own test file, named after the module, covering its normal behavior and its edge cases.

**Why this priority**: The runner is only useful with tests in it, and these modules hold the rules guests and staff depend on (booking abuse checks, email and phone validation, opening hours, message-usage billing periods, notification readiness).

**Independent Test**: For each listed module, a matching `tests/unit/<module>.test.ts` exists and passes, and breaking the module's rule makes it fail.

**Acceptance Scenarios**:

1. **Given** each of `email-typo`, `email-validation`, `phone-validation`, `working-hours-open-now`, `working-hours-schema`, `message-usage-period`, `notification-status`, `site-url`, `client-ip`, **When** the suite runs, **Then** a test file with the same name covers its exported behavior, including invalid and boundary inputs.
2. **Given** `booking-guard`, **When** the suite runs, **Then** its database-free exports (the phone key and the bot check) are tested, and the rate-limit and recording functions are not.
3. **Given** `reservation-availability`, **When** the suite runs, **Then** its slot rules are tested against fixed, in-memory working hours and closures, never a real database.

---

### Edge Cases

- Time-dependent rules (open now, usage period, bot-fill timing) must be tested with a fixed clock, so results do not change with the date or the machine's time zone. The restaurant's time zone is `Europe/Lisbon`.
- Modules that read environment variables (`notification-status`, `site-url`, `client-ip`) must be tested with explicit values set and restored, so the developer's own `.env` never changes the result.
- A module that imports the database client at load time must still be importable in tests without a database URL.
- If a test reveals a genuine bug in a module, the test records the current behavior or is flagged to the owner; production code is not changed in this feature.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The project MUST provide a `test` command that runs every unit test once and exits non-zero on any failure.
- **FR-002**: The project MUST provide a `test:changed` command that runs only the tests affected by uncommitted changes, and succeeds when none are affected.
- **FR-003**: Unit tests MUST live under `tests/unit/` as `<module>.test.ts`, one file per `src/lib` module, and MUST be able to import app code through the `@/` alias.
- **FR-004**: Unit tests MUST run with no database, network access, secrets or `.env` file.
- **FR-005**: Starter tests MUST exist for: `booking-guard` (pure exports only), `email-typo`, `email-validation`, `phone-validation`, `working-hours-open-now`, `working-hours-schema`, `reservation-availability` (store reads replaced by fixed in-memory data), `message-usage-period`, `notification-status` (pure exports only), `site-url`, `client-ip`.
- **FR-006**: Each starter test file MUST cover normal use plus invalid, empty and boundary inputs for the module's exported behavior.
- **FR-007**: Tests MUST NOT depend on the current date, the machine's time zone, or the developer's environment variables.
- **FR-008**: This feature MUST NOT change production behavior: no edits to files under `src/` and no change to the app build output. Only test configuration, `package.json` scripts and dev dependencies, and files under `tests/` are added.
- **FR-009**: `*-store.ts` modules and the database-calling functions of `booking-guard` are out of scope.
- **FR-010**: Running the new commands MUST NOT disturb `npm run lint` or `npm run build`; both continue to pass.

### Key Entities

- **Unit test file**: one per module, named `<module>.test.ts`, in `tests/unit/`.
- **Module under test**: a business-rule file in `src/lib/` that can run without a database.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A developer with a fresh checkout can run the whole unit suite with one command and get a result in under 30 seconds.
- **SC-002**: After editing a single module, the changed-only command runs only the related tests and finishes in under 10 seconds.
- **SC-003**: All 11 listed modules have a matching test file, and the full suite passes with zero failures and zero skipped tests.
- **SC-004**: Running the suite twice, on different dates and in different time zones, gives identical results.
- **SC-005**: `npm run lint` and `npm run build` pass before and after the change, and no production source file is modified.

## Assumptions

- Vitest is the runner, mirroring the owner's other project (`cutler_integration`), so the two projects share one testing style.
- `tests/` is a new top-level folder; unit tests are a separate area from the app code and are not shipped in the build.
- Replacing a module's store dependencies with fixed in-memory data (for `reservation-availability` and the module-load import of the database client) is acceptable inside tests; how is decided in the plan.
- Browser/end-to-end tests, CI configuration and coverage thresholds are out of scope; they can be added later.
- The constitution's quality-gate wording ("The project has no automated test suite yet") becomes outdated; amending it, and adding `npm test` to the pre-merge checks, is proposed as a follow-up through `/speckit-constitution`, not done here.
- Genuine bugs found while writing tests are reported to the owner rather than fixed in this feature.
