# Architectural Decisions

This file records major design choices and their rationale.

---

## [2026-02-06] ACLI Mocking Strategy (from Momus review)
**Decision**: Use Dependency Injection pattern for AcliRunner
**Rationale**: Enables testing without real Jira/ACLI, satisfies "zero human intervention" verification requirement
**Pattern**:
- `AcliRunner` interface with `runAcli()` method
- `RealAcliRunner` for production (uses Deno.Command)
- `MockAcliRunner` for tests (canned responses)
- All ACLI functions accept optional `runner` parameter

---

## [2026-02-06] Import Strategy for Standard Library
**Decision**: Use JSR for @std packages instead of deno.land/std
**Rationale**: JSR (@std packages) is newer Deno standard, cleaner versioning
**Package versions**:
- @std/front-matter@^0.216.0
- @std/yaml@^0.216.0
**Trade-off**: Requires Deno v1.41+ which supports JSR imports

---

