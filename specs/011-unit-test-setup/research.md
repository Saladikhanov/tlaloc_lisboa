# Research: Unit test setup

## Runner

- **Decision**: Vitest 5.1.2, pinned.
- **Rationale**: Owner's other project (`cutler_integration`) already uses it with the same config shape. Native TypeScript and ESM, the `@` alias is one line, and it has built-in `--changed` and `related` modes, so no extra tooling is needed for "run only what changed". Node 26 is supported.
- **Alternatives**: Jest (needs a transform for TypeScript/ESM and more config); `node:test` (no alias support or `--changed`, weaker mocking).

## Running only what changed

- **Decision**: `vitest run --changed` for uncommitted work. `vitest run --changed main` (or `vitest related <files>`) can be used by hand to compare against the main branch.
- **Rationale**: Vitest follows the import graph, so a change to a module runs the tests that import it, and a change to `vitest.config.ts` or `package.json` reruns everything.
- **Alternatives**: a custom script mapping `src/lib/x.ts` to `tests/unit/x.test.ts` (breaks on shared modules, extra code to maintain).

## Importing modules that load Prisma

- **Decision**: No mock for `booking-guard`; mock the store modules for `reservation-availability` and `notification-status`.
- **Rationale**: `src/lib/prisma.ts` returns `null` when `DATABASE_URL` is unset, so loading it is harmless, and the generated client is present in `node_modules`. Store modules call `prisma` at call time, so only the functions that run need fakes.
- **Alternatives**: refactor modules to take dependencies as arguments (edits `src/`, violates FR-008); a global Prisma mock (hides what each test depends on).

## Time and environment

- **Decision**: Fake timers or an explicit `now` argument, `vi.stubEnv` with cleanup, and one verification run under a different `TZ`.
- **Rationale**: Satisfies FR-007 and SC-004 without changing source.

## Type-check and lint of tests

- **Decision**: Keep tests inside the existing `tsconfig` and ESLint scope; no separate config.
- **Rationale**: `tsconfig.json` already includes `**/*.ts`, so `next build` type-checks `tests/`. Vitest globals are not enabled; tests import `describe`, `it`, `expect`, `vi` explicitly, which keeps the types resolvable without tsconfig changes.
- **Alternatives**: exclude `tests/` from tsconfig (hides type errors in tests).
