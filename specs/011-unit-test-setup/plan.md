# Implementation Plan: Unit test setup

**Branch**: `017-fix-email-table` (current; spec dir `011-unit-test-setup`) | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/011-unit-test-setup/spec.md`

## Summary

Add Vitest as the unit test runner, two npm scripts (`test`, `test:changed`), and one starter test file per `src/lib` business-rule module (11 modules). No production file changes. Modules that import stores or Prisma are tested through their pure exports or with the store modules replaced by in-memory fakes. Approach mirrors `cutler_integration` (same config shape, flat `tests/unit/`).

## Technical Context

**Language/Version**: TypeScript 5 (strict), Node 26 (local), ESM

**Primary Dependencies**: `vitest` (new, dev only, pinned to the current release 5.1.2). No other new packages.

**Storage**: N/A. Tests never touch a database. `src/lib/prisma.ts` already yields `null` when `DATABASE_URL` is unset, so importing it in tests is safe.

**Testing**: Vitest, `environment: "node"`, include `tests/unit/**/*.test.ts`, alias `@` → `src`.

**Target Platform**: developer machines (macOS) and, later, CI

**Project Type**: single Next.js web app

**Performance Goals**: full suite under 30 s, changed-only run under 10 s (SC-001, SC-002)

**Constraints**: no network, secrets, `.env`, wall-clock date or machine time zone; no edits under `src/`; `npm run lint` and `npm run build` keep passing

**Scale/Scope**: 11 test files, roughly 700 lines of source under test

## Constitution Check

| Principle | Result |
|-----------|--------|
| I. Bilingual | N/A. No guest-facing strings. |
| II. Thin routes, logic in `src/lib` | Pass. Tests target the `src/lib` rules; routes untouched. |
| III. Admin private | N/A. |
| IV. Reservations never lost | Pass. No runtime change; availability rules gain tests. |
| V. Migrations | N/A. No schema change. |
| VI. Mobile-first / SEO | N/A. |
| VII. Design system | N/A. |
| VIII. Simplicity | Pass with note. One new dev dependency, justified by the quality-gate line "pure logic should be introduced with tests when a test runner is added". No new service or abstraction. |
| Quality gates | Note. The constitution says "no automated test suite yet". Amending it (and adding `npm test` to pre-merge checks) is a follow-up via `/speckit-constitution`, not part of this feature. |

Post-design re-check: unchanged, no violations. Complexity Tracking not needed.

## Project Structure

### Documentation (this feature)

```text
specs/011-unit-test-setup/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
└── tasks.md        # created by /speckit-tasks
```

No `contracts/`: the feature exposes no external interface.

### Source Code (repository root)

```text
vitest.config.mts           # new
package.json                # + devDependency vitest, + scripts test, test:changed
tests/
└── unit/
    ├── booking-guard.test.ts
    ├── client-ip.test.ts
    ├── email-typo.test.ts
    ├── email-validation.test.ts
    ├── message-usage-period.test.ts
    ├── notification-status.test.ts
    ├── phone-validation.test.ts
    ├── reservation-availability.test.ts
    ├── site-url.test.ts
    ├── working-hours-open-now.test.ts
    └── working-hours-schema.test.ts
```

**Structure Decision**: flat `tests/unit/<module>.test.ts`, as in `cutler_integration`. `tests/` is outside `src/`, so it is not bundled by `next build`. It is still type-checked by `next build` (tsconfig includes `**/*.ts`) and linted by `npm run lint`, so test files must be type-clean and lint-clean.

## Design decisions

1. **Runner config**: `vitest.config.mts` with `resolve.alias["@"]` → `./src`, `test.environment: "node"`, `test.include: ["tests/unit/**/*.test.ts"]`. Same as cutler.
2. **Scripts**: `"test": "vitest run"`, `"test:changed": "vitest run --changed"`. `--changed` uses git to find uncommitted files and runs tests whose import graph reaches them; with none it exits 0 (`passWithNoTests` is not needed for `--changed`, verified in quickstart).
3. **Clock**: tests that depend on time call `vi.useFakeTimers()` / `vi.setSystemTime(...)`, or pass `now` explicitly where the function accepts it (`looksLikeBot(…, now)`). Dates are written as UTC instants with the expected Lisbon result stated, covering both the winter (UTC+0) and summer (UTC+1) offsets. Time zone independence is checked by running the suite once with `TZ=America/Los_Angeles`.
4. **Environment variables**: `vi.stubEnv(...)` plus `vi.unstubAllEnvs()` in `afterEach`, so the developer's `.env` and shell never leak in (`site-url`, `notification-status`).
5. **Store-dependent modules**:
   - `reservation-availability`: `vi.mock("@/lib/working-hours-store")` and `vi.mock("@/lib/reservation-closure-store")` with fixed in-memory data.
   - `notification-status`: test `maskEmail`, `telegramStatus`, `emailStatus`, `emailSenderConfigured`, `buildNotificationState`. Only `getNotificationState` (it calls the settings store) is excluded. The settings store module is mocked so its import does not load Prisma.
   - `booking-guard`: test `phoneKeyOf` and `looksLikeBot`. Importing the module loads `prisma.ts`, which is safe without `DATABASE_URL`; no mock is needed. If that import fails in practice, mock `@/lib/prisma`.
   - `working-hours-schema`, `working-hours-open-now`: they import only types from the store, which are erased at build, so no mock is needed.
6. **Bugs found**: a test that exposes a real defect is reported to the owner; the test pins current behavior with a clear name, or is left out and listed. `src/` is not edited here.
7. **Out of scope**: `*-store.ts`, Playwright, CI workflow, coverage thresholds, constitution amendment.

## Complexity Tracking

None.
