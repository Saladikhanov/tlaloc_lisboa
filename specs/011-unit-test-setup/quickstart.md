# Quickstart: Unit test setup

Prerequisites: `npm install` done. No `.env`, database or network needed.

1. **Whole suite**: `npm test`. Expect all 11 files to run, zero failures, zero skipped, finishing in under 30 s.
2. **Failure is detected**: temporarily change a rule in one module (for example the digit count in `phoneKeyOf`), run `npm test`, expect a failing test and a non-zero exit code (`echo $?`). Revert the change.
3. **Changed-only, one module**: edit any line of `src/lib/email-typo.ts` (do not commit), run `npm run test:changed`. Expect only `email-typo.test.ts` (plus tests that import it) to run. Revert.
4. **Changed-only, nothing affected**: with a clean tree, run `npm run test:changed`. Expect a successful exit and no tests run. Change a file no test imports (a page or component) and repeat: same result.
5. **Time-zone independence**: `TZ=America/Los_Angeles npm test` and `TZ=Asia/Tokyo npm test` give the same pass result as step 1.
6. **No environment leakage**: `DATABASE_URL= APP_BASE_URL=https://example.invalid npm test` still passes.
7. **No regression**: `npm run lint` and `npm run build` pass; `git diff --stat -- src` shows no changes.
