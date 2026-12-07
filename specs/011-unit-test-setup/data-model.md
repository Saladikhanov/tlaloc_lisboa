# Data Model: Unit test setup

No database or persisted data. The feature adds files only.

| Entity | Description | Rule |
|--------|-------------|------|
| Test file | `tests/unit/<module>.test.ts` | One per `src/lib` module under test; name matches the module |
| Module under test | `src/lib/<module>.ts` | Unchanged; exercised through its exports |
| In-memory fixture | Fixed working hours, closures, settings, dates | Defined inside the test file; never read from the database or `.env` |
