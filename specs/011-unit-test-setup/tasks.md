---

description: "Task list for unit test setup"
---

# Tasks: Unit test setup

**Input**: Design documents from `/specs/011-unit-test-setup/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, quickstart.md

**Tests**: The test files are the deliverable of this feature (User Story 3); they are listed as implementation tasks, not as a separate TDD layer.

**Organization**: Tasks are grouped by user story. Every test file is a separate file, so the module tests in Phase 5 can run in parallel.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: US1 run the whole suite, US2 run only what changed, US3 starter tests

## Rules for every task

- No edits under `src/` (FR-008). If a test finds a real bug, record it in the Notes section at the bottom of this file and pin current behavior or leave the case out; do not fix it here.
- Tests import `describe`, `it`, `expect`, `vi` explicitly from `vitest` (no globals).
- Time: fake timers or an explicit `now`; env: `vi.stubEnv` with `vi.unstubAllEnvs()` in `afterEach`.
- Each test file covers normal use plus invalid, empty and boundary inputs (FR-006).

---

## Phase 1: Setup

- [x] T001 Install `vitest@5.1.2` as an exact-pinned dev dependency (`npm install --save-dev --save-exact vitest@5.1.2`), updating `package.json` and `package-lock.json`
- [x] T002 Create `vitest.config.mts` at the repo root: `resolve.alias["@"]` to `./src`, `test.environment: "node"`, `test.include: ["tests/unit/**/*.test.ts"]`

---

## Phase 2: Foundational

- [x] T003 Add scripts to `package.json`: `"test": "vitest run"` and `"test:changed": "vitest run --changed"`
- [x] T004 Write a throwaway smoke test `tests/unit/smoke.test.ts` that imports `@/lib/site-url` and asserts one value; run `npm test` to prove the runner, alias and TypeScript work, then delete the file

**Checkpoint**: runner works; module tests can start.

---

## Phase 3: User Story 1 - Run the whole unit suite with one command (P1)

**Goal**: `npm test` runs every unit test with no database, network or `.env`, and exits non-zero on failure.

**Independent Test**: quickstart steps 1, 2 and 6.

- [x] T005 [US1] Verify `npm test` passes with the Phase 5 files present, with `DATABASE_URL=` and `APP_BASE_URL=https://example.invalid` set, and that a deliberately broken rule (revert afterwards) gives a failing test and a non-zero exit code

---

## Phase 4: User Story 2 - Run only the tests affected by my changes (P1)

**Goal**: `npm run test:changed` runs only tests that depend on uncommitted changes and succeeds when none do.

**Independent Test**: quickstart steps 3 and 4.

- [x] T006 [US2] Verify `npm run test:changed` on a clean tree exits 0 without running tests; if Vitest exits non-zero when nothing matches, add `--passWithNoTests` to the script in `package.json`
- [x] T007 [US2] Verify that editing `src/lib/email-typo.ts` (revert afterwards) runs only `tests/unit/email-typo.test.ts` and any test that imports it; verify editing a page or component runs nothing

---

## Phase 5: User Story 3 - Starter tests for the pure business rules (P2)

**Goal**: one passing test file per module, named after it.

**Independent Test**: `npm test` passes; each file fails when its module's rule is broken.

All tasks below are independent files and can run in parallel.

- [x] T008 [P] [US3] `tests/unit/client-ip.test.ts`: first `x-forwarded-for` entry, trimming, `x-real-ip` fallback, `"unknown"` fallback, 64-character cap
- [x] T009 [P] [US3] `tests/unit/site-url.test.ts`: default origin, `APP_BASE_URL` before `NEXT_PUBLIC_APP_URL`, value without `http` gets `https://`, with `vi.stubEnv`
- [x] T010 [P] [US3] `tests/unit/phone-validation.test.ts`: read `src/lib/phone-validation.ts` first; valid numbers, formatting characters, letters, empty and too-short or too-long input
- [x] T011 [P] [US3] `tests/unit/email-validation.test.ts`: read `src/lib/email-validation.ts` first; valid addresses, missing `@`, missing domain, spaces, empty
- [x] T012 [P] [US3] `tests/unit/email-typo.test.ts`: read `src/lib/email-typo.ts` first; known domain typos get a suggestion, correct domains and unknown domains do not, case and whitespace handling
- [x] T013 [P] [US3] `tests/unit/booking-guard.test.ts`: `phoneKeyOf` (digits only, last 12, fallback when no digits) and `looksLikeBot` (honeypot filled, form opened under `MIN_FILL_MS`, missing or invalid `openedAt`, normal fill, explicit `now`); do not test `isBookingRateLimited`, `mayEmailGuest`, `recordBooking`
- [x] T014 [P] [US3] `tests/unit/working-hours-schema.test.ts`: read `src/lib/working-hours-schema.ts` first; valid and invalid day or time input, open after close, closed days
- [x] T015 [P] [US3] `tests/unit/working-hours-open-now.test.ts`: fixed clock in `Europe/Lisbon`; open, closed, exactly at open and close time, closed day, a UTC instant in winter and in summer
- [x] T016 [P] [US3] `tests/unit/message-usage-period.test.ts`: period id, start and end at Lisbon midnight, billing day 1 and 28, month and year rollover, daylight-saving boundaries, `MIN_BILLING_DAY` and `MAX_BILLING_DAY` limits
- [x] T017 [P] [US3] `tests/unit/notification-status.test.ts`: `vi.mock("@/lib/notification-settings-store")`; `maskEmail`, `telegramStatus` and `emailStatus` with env set and unset, `emailSenderConfigured`, `buildNotificationState`; assert no token, password or unmasked default address appears in any output; do not test `getNotificationState`
- [x] T018 [P] [US3] `tests/unit/reservation-availability.test.ts`: `vi.mock("@/lib/working-hours-store")` and `vi.mock("@/lib/reservation-closure-store")` with in-memory data; `listAvailableReservationSlots` (invalid date string, closed day, full-day closure, partial closure, normal day) and `listAvailableReservationSlotsForMonth`; fixed clock so past slots are deterministic

---

## Phase 6: Polish

- [x] T019 Run `TZ=America/Los_Angeles npm test` and `TZ=Asia/Tokyo npm test`; both must match the normal run (quickstart step 5, SC-004)
- [x] T020 Run `npm run lint` and `npm run build`; both must pass, and `git diff --stat -- src` must show no changes (quickstart step 7, SC-005)
- [x] T021 Confirm timings: `npm test` under 30 s and `npm run test:changed` under 10 s (SC-001, SC-002); confirm zero skipped tests (SC-003)
- [x] T022 Mention `npm test` and `npm run test:changed` in the Commands list of `CLAUDE.md` and in `README.md` if it has a commands section

---

## Dependencies & Execution Order

- Phase 1 → Phase 2 → everything else.
- Phase 5 tasks (T008-T018) are independent of each other and depend only on Phase 2.
- US1 verification (T005) and US2 verification (T006, T007) need at least one Phase 5 file; run them after Phase 5.
- Phase 6 runs last.

### Parallel example

T008 to T018 can be written together; each touches one new file.

## Implementation Strategy

- **MVP**: Phases 1 and 2, plus T008 and T009 (the simplest modules), then T005. That proves the runner end to end.
- Then add the remaining modules, easiest first (T010 to T012), then the time-based and mocked ones (T013 to T018).
- Verify US2 (T006, T007) once several test files exist, then Polish.
- Commit per phase.

## Notes

- Vitest 5.1.2 needs `@types/node` 22 or 24+; the project had `^20`, so `@types/node` was bumped to `^22.20.7` (types only; lint, tsc and build pass).
- The config is `vitest.config.mts` (not `.ts`): the package is CommonJS and Vite warns about ESM syntax in a `.ts` config.
- `test:changed` needs no `--passWithNoTests`: with no changed or no affected files Vitest exits 0 by itself (T006).
- Quirk, not fixed: `getSiteBaseUrl` uses `??`, so an empty `APP_BASE_URL=""` yields `https://` instead of falling through to the default. Not pinned by a test.
- Quirk, not fixed: `computeIsOpenNow` counts the closing minute as open (`<=`), while `reservation-availability` excludes the closing time from slots. Pinned in `working-hours-open-now.test.ts`.
- Bugs found while writing tests are recorded here, not fixed.
- Constitution amendment (quality gate says "no automated test suite yet") is a separate follow-up via `/speckit-constitution`.
