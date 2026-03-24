# ACLI Zod Parsing & Auth Status Check

## TL;DR

> **Quick Summary**: Fix `listLinks()` crash by parsing ACLI's `{ issueLinks: [...] }` response format, add Zod validation for all ACLI JSON responses to get better error messages, and add `acli auth status` check before commands.
> 
> **Deliverables**:
> - Fixed `listLinks()` function that handles real ACLI response format
> - Zod schemas for ACLI JSON responses (`src/core/schemas.ts`)
> - `checkAuthStatus()` function using `acli auth status`
> - Auth check integration in diff/push/pull commands
> - Updated tests for new response format + new tests for validation errors
> 
> **Estimated Effort**: Medium (5-7 tasks)
> **Parallel Execution**: YES - 2 waves
> **Critical Path**: Task 1 (Zod setup) → Task 2 (schemas) → Task 3 (listLinks) → Task 5 (commands)

---

## Context

### Original Request
User reported `TypeError: remote is not iterable` crash when running JAC CLI commands. Root cause: `listLinks()` expects ACLI to return a raw array, but ACLI actually returns:
```json
{
  "issueLinks": [
    { "id": "67770", "outwardIssueKey": "PIX-137", "typeName": "Blocker" }
  ]
}
```

Additionally, user requested:
1. Add Zod for parsing all ACLI JSON responses with better error messages
2. Add `acli auth status` check to verify user is logged in before commands

### Interview Summary
**Key Discussions**:
- Auth check should be per-command (diff, push, pull), not global
- Auth failure: show helpful error "Not authenticated. Run 'acli auth login'" + exit code 1
- Only handle outward links for now (inward can be added later)
- TDD approach for all changes

**User-Provided Examples**:
```bash
# Not authenticated
acli auth status
✗ Error: unauthorized: use 'acli auth login' to authenticate

# Authenticated  
acli auth status
✓ Authenticated
  Site: apploft.jira.com
  Email: sven.mueller@apploft.de
```

### Metis Review
**Identified Gaps** (addressed):
- **Field name mapping**: ACLI uses `outwardIssueKey`/`typeName`, code expects `outKey`/`type` → Transform during parsing
- **Missing `create` command auth**: Not adding auth to create.ts (out of scope per user's request)
- **Test mock format wrong**: `tests/acli_test.ts` uses old format → Update in Task 4
- **Zod strict mode**: Should allow extra fields from ACLI → Use `.passthrough()` in schemas
- **Empty response handling**: If `issueLinks` is null/undefined → Treat as empty array

---

## Work Objectives

### Core Objective
Fix the `listLinks()` crash and add robust JSON validation with Zod, plus authentication checks before ACLI operations.

### Concrete Deliverables
- `deno.json`: Zod dependency added
- `src/core/schemas.ts`: Zod schemas for ACLI responses
- `src/core/acli.ts`: Updated `listLinks()`, `getIssue()`, new `checkAuthStatus()`
- `src/cli/commands/diff.ts`: Auth check before operations
- `src/cli/commands/push.ts`: Auth check before operations
- `src/cli/commands/pull.ts`: Auth check before operations
- `tests/acli_test.ts`: Updated mocks + new validation tests
- `tests/auth_test.ts`: New tests for auth status

### Definition of Done
- [ ] `deno task test` passes (all tests green)
- [ ] `deno task check` passes (no type errors)
- [ ] `deno task lint` passes (no lint errors)
- [ ] `listLinks()` correctly parses `{ issueLinks: [...] }` format
- [ ] Zod validation errors show which field failed
- [ ] Commands fail with helpful message when not authenticated

### Must Have
- Zod schemas for `listLinks` and `getIssue` responses
- Field transformation: `outwardIssueKey` → `outKey`, `typeName` → `type`
- `checkAuthStatus()` function
- Auth checks in diff/push/pull commands
- Updated test mocks to match real ACLI format

### Must NOT Have (Guardrails)
- ❌ DO NOT change `LinkInfo` type signature - transform ACLI response TO this type
- ❌ DO NOT handle inward links (outward only per scope)
- ❌ DO NOT add Zod to functions that don't return JSON (createIssue, editIssue, createLink, deleteLink)
- ❌ DO NOT modify `AcliRunner` interface
- ❌ DO NOT add auth check to `create` command
- ❌ DO NOT add retry logic or auth caching
- ❌ DO NOT add `--skip-auth` flag
- ❌ DO NOT validate frontmatter with Zod

---

## Verification Strategy

> **UNIVERSAL RULE: ZERO HUMAN INTERVENTION**
>
> ALL tasks in this plan MUST be verifiable WITHOUT any human action.

### Test Decision
- **Infrastructure exists**: YES (Deno's built-in test runner)
- **Automated tests**: TDD
- **Framework**: Deno test

### If TDD Enabled

Each TODO follows RED-GREEN-REFACTOR:

**Task Structure:**
1. **RED**: Write failing test first
2. **GREEN**: Implement minimum code to pass
3. **REFACTOR**: Clean up while keeping green

### Agent-Executed QA Scenarios (MANDATORY — ALL tasks)

**Verification Tool by Deliverable Type:**

| Type | Tool | How Agent Verifies |
|------|------|-------------------|
| **Unit Tests** | Bash (deno test) | Run specific test file, assert pass count |
| **Type Check** | Bash (deno check) | Run check, assert no errors |
| **Lint** | Bash (deno lint) | Run lint, assert no warnings |

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately):
├── Task 1: Add Zod dependency [no dependencies]
└── Task 4: Add auth status function + tests [no dependencies]

Wave 2 (After Wave 1):
├── Task 2: Create Zod schemas [depends: 1]
└── Task 3: Fix listLinks with Zod [depends: 1, 2]

Wave 3 (After Wave 2):
├── Task 5: Add Zod to getIssue [depends: 2]
└── Task 6: Update test mocks [depends: 3]

Wave 4 (After Wave 3):
└── Task 7: Integrate auth checks in commands [depends: 4, 6]

Critical Path: Task 1 → Task 2 → Task 3 → Task 7
Parallel Speedup: ~30% faster than sequential
```

### Dependency Matrix

| Task | Depends On | Blocks | Can Parallelize With |
|------|------------|--------|---------------------|
| 1 | None | 2, 3, 5 | 4 |
| 2 | 1 | 3, 5 | 4 |
| 3 | 1, 2 | 6, 7 | - |
| 4 | None | 7 | 1, 2 |
| 5 | 2 | - | 6 |
| 6 | 3 | 7 | 5 |
| 7 | 4, 6 | None | - |

### Agent Dispatch Summary

| Wave | Tasks | Recommended Agents |
|------|-------|-------------------|
| 1 | 1, 4 | task(category="quick") - simple additions |
| 2 | 2, 3 | task(category="unspecified-low") - schema + fix |
| 3 | 5, 6 | task(category="quick") - apply patterns |
| 4 | 7 | task(category="unspecified-low") - integration |

---

## TODOs

- [x] 1. Add Zod dependency to deno.json

  **What to do**:
  - Add Zod to `deno.json` imports section
  - Verify import works with a simple test

  **Must NOT do**:
  - Add any other dependencies
  - Modify any other config

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Single file, trivial change
  - **Skills**: `[]`
    - No special skills needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 4)
  - **Blocks**: Tasks 2, 3, 5
  - **Blocked By**: None

  **References**:
  
  **Pattern References**:
  - `deno.json:4-11` - Existing imports section showing the pattern for adding dependencies

  **External References**:
  - Zod npm: `npm:zod@^3.22.0` - The import specifier format for Deno

  **WHY Each Reference Matters**:
  - `deno.json` shows the JSR/npm import pattern used in this project

  **Acceptance Criteria**:

  **RED Phase**:
  - [ ] Create test file `tests/zod_import_test.ts` that imports Zod and creates a simple schema
  - [ ] `deno test tests/zod_import_test.ts` → FAIL (Zod not found)

  **GREEN Phase**:
  - [ ] Add `"zod": "npm:zod@^3.22.0"` to deno.json imports
  - [ ] `deno test tests/zod_import_test.ts` → PASS

  **Agent-Executed QA Scenarios**:

  ```
  Scenario: Zod import works
    Tool: Bash (deno test)
    Preconditions: None
    Steps:
      1. Create test file: tests/zod_import_test.ts with content:
         import { z } from "zod";
         Deno.test("Zod import works", () => {
           const schema = z.string();
           schema.parse("test");
         });
      2. Run: deno test tests/zod_import_test.ts
      3. Assert: Exit code 0
      4. Assert: Output contains "1 passed"
    Expected Result: Zod can be imported and used
    Evidence: Test output captured
  ```

  **Commit**: YES
  - Message: `feat(deps): add zod for ACLI response validation`
  - Files: `deno.json`, `tests/zod_import_test.ts`
  - Pre-commit: `deno test tests/zod_import_test.ts`

---

- [x] 2. Create Zod schemas for ACLI responses

  **What to do**:
  - Create `src/core/schemas.ts` with schemas for:
    - `AcliLinkResponse` - the `{ issueLinks: [...] }` wrapper
    - `AcliLinkItem` - individual link from ACLI: `{ id, outwardIssueKey, typeName }`
    - `AcliIssueResponse` - for `getIssue` response
  - Export transform function `transformAcliLink()` to convert ACLI format to `LinkInfo`

  **Must NOT do**:
  - Modify `LinkInfo` type in `types.ts`
  - Add schemas for non-JSON ACLI functions
  - Use Zod strict mode (allow extra fields with `.passthrough()`)

  **Recommended Agent Profile**:
  - **Category**: `unspecified-low`
    - Reason: New file creation with moderate complexity
  - **Skills**: `[]`
    - No special skills needed

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 2
  - **Blocks**: Tasks 3, 5
  - **Blocked By**: Task 1

  **References**:

  **Pattern References**:
  - `src/types.ts:64-69` - Existing `LinkInfo` type that schemas must transform TO

  **API/Type References**:
  - `src/types.ts:22-31` - Existing `IssueData` type for getIssue schema

  **External References**:
  - Zod docs: https://zod.dev/?id=basic-usage - Schema definition syntax
  - Zod transform: https://zod.dev/?id=transform - How to transform parsed values

  **WHY Each Reference Matters**:
  - `LinkInfo` type shows the TARGET format we must transform to
  - `IssueData` shows what fields `getIssue` should validate
  - Zod transform docs show how to map field names during parsing

  **ACLI Response Format** (from user):
  ```json
  {
    "issueLinks": [
      { "id": "67770", "outwardIssueKey": "PIX-137", "typeName": "Blocker" }
    ]
  }
  ```

  **Field Mapping Required**:
  | ACLI Field | LinkInfo Field |
  |------------|----------------|
  | `id` | `id` |
  | `outwardIssueKey` | `outKey` |
  | (hardcode issueKey) | `inKey` |
  | `typeName` | `type` |

  **Acceptance Criteria**:

  **RED Phase**:
  - [ ] Create test file `tests/schemas_test.ts` with tests for:
    - Valid link response parses correctly
    - Missing `issueLinks` field fails with clear error
    - Invalid link item (missing id) fails with field name in error
    - Transform produces correct `LinkInfo` structure
  - [ ] `deno test tests/schemas_test.ts` → FAIL (schemas.ts doesn't exist)

  **GREEN Phase**:
  - [ ] Create `src/core/schemas.ts` with:
    - `AcliLinkItemSchema` - validates individual link
    - `AcliLinkResponseSchema` - validates wrapper with `issueLinks` array
    - `transformAcliLinks(response, issueKey)` - transforms to `LinkInfo[]`
  - [ ] `deno test tests/schemas_test.ts` → PASS

  **Agent-Executed QA Scenarios**:

  ```
  Scenario: Valid link response parses and transforms correctly
    Tool: Bash (deno test)
    Preconditions: Task 1 complete (Zod available)
    Steps:
      1. Test parses: { "issueLinks": [{ "id": "123", "outwardIssueKey": "TEST-456", "typeName": "Blocks" }] }
      2. Assert: No error thrown
      3. Assert: Transformed result is [{ id: "123", outKey: "TEST-456", inKey: "TEST-123", type: "Blocks" }]
    Expected Result: ACLI format transformed to LinkInfo format
    Evidence: Test output captured

  Scenario: Missing issueLinks field gives clear error
    Tool: Bash (deno test)
    Preconditions: Task 1 complete
    Steps:
      1. Test parses: { "otherField": [] }
      2. Assert: ZodError thrown
      3. Assert: Error message contains "issueLinks"
    Expected Result: Zod error identifies the missing field
    Evidence: Test output captured

  Scenario: Empty issueLinks array is valid
    Tool: Bash (deno test)
    Preconditions: Task 1 complete
    Steps:
      1. Test parses: { "issueLinks": [] }
      2. Assert: No error thrown
      3. Assert: Transformed result is []
    Expected Result: Empty array handled gracefully
    Evidence: Test output captured

  Scenario: Null issueLinks treated as empty array
    Tool: Bash (deno test)
    Preconditions: Task 1 complete
    Steps:
      1. Test parses: { "issueLinks": null }
      2. Assert: No error thrown OR clear error
      3. Assert: Result is [] or informative error
    Expected Result: Null handled gracefully
    Evidence: Test output captured
  ```

  **Commit**: YES
  - Message: `feat(acli): add Zod schemas for ACLI response validation`
  - Files: `src/core/schemas.ts`, `tests/schemas_test.ts`
  - Pre-commit: `deno test tests/schemas_test.ts`

---

- [x] 3. Fix listLinks to use Zod schema and transform response

  **What to do**:
  - Import schemas from `src/core/schemas.ts`
  - Replace `JSON.parse(result.stdout)` with Zod parse + transform
  - Pass issue key to transform function for `inKey` field

  **Must NOT do**:
  - Change function signature of `listLinks()`
  - Change return type (still `Promise<LinkInfo[]>`)
  - Modify `LinkInfo` type

  **Recommended Agent Profile**:
  - **Category**: `unspecified-low`
    - Reason: Targeted fix with clear before/after
  - **Skills**: `[]`
    - No special skills needed

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 2 (after Task 2)
  - **Blocks**: Tasks 6, 7
  - **Blocked By**: Tasks 1, 2

  **References**:

  **Pattern References**:
  - `src/core/acli.ts:145-158` - Current `listLinks()` implementation to modify
  - `src/core/acli.ts:104-117` - `getIssue()` pattern for JSON parsing (will use similar Zod pattern)

  **API/Type References**:
  - `src/core/schemas.ts` (from Task 2) - The schemas to import and use

  **WHY Each Reference Matters**:
  - `listLinks()` is the exact code to modify - shows current broken implementation
  - `getIssue()` shows the existing error handling pattern to maintain consistency

  **Current Code** (BROKEN):
  ```typescript
  // src/core/acli.ts:157
  return JSON.parse(result.stdout);  // Assumes array, gets object
  ```

  **Target Code**:
  ```typescript
  import { AcliLinkResponseSchema, transformAcliLinks } from "./schemas.ts";
  
  // In listLinks():
  const parsed = AcliLinkResponseSchema.parse(JSON.parse(result.stdout));
  return transformAcliLinks(parsed, key);
  ```

  **Acceptance Criteria**:

  **RED Phase**:
  - [ ] Add test in `tests/acli_test.ts`:
    - `listLinks parses ACLI object format` - mock returns `{ issueLinks: [...] }`
    - Assert: Returns `LinkInfo[]` with correct field names
  - [ ] `deno test tests/acli_test.ts --filter "parses ACLI object"` → FAIL

  **GREEN Phase**:
  - [ ] Update `listLinks()` to use Zod schema
  - [ ] `deno test tests/acli_test.ts --filter "parses ACLI object"` → PASS

  **REFACTOR Phase**:
  - [ ] Ensure error messages from Zod are propagated clearly
  - [ ] `deno test tests/acli_test.ts` → ALL PASS

  **Agent-Executed QA Scenarios**:

  ```
  Scenario: listLinks handles real ACLI response format
    Tool: Bash (deno test)
    Preconditions: Tasks 1, 2 complete
    Steps:
      1. Mock returns: { "issueLinks": [{ "id": "67770", "outwardIssueKey": "PIX-137", "typeName": "Blocker" }] }
      2. Call: listLinks("TEST-123", mockRunner)
      3. Assert: Result is [{ id: "67770", outKey: "PIX-137", inKey: "TEST-123", type: "Blocker" }]
    Expected Result: ACLI format correctly transformed to LinkInfo
    Evidence: Test output captured

  Scenario: listLinks returns empty array for no links
    Tool: Bash (deno test)
    Preconditions: Tasks 1, 2 complete
    Steps:
      1. Mock returns: { "issueLinks": [] }
      2. Call: listLinks("TEST-123", mockRunner)
      3. Assert: Result is []
    Expected Result: Empty array handled
    Evidence: Test output captured

  Scenario: listLinks shows Zod error for malformed response
    Tool: Bash (deno test)
    Preconditions: Tasks 1, 2 complete
    Steps:
      1. Mock returns: { "wrongField": [] }
      2. Call: listLinks("TEST-123", mockRunner)
      3. Assert: Error thrown
      4. Assert: Error message contains "issueLinks"
    Expected Result: Clear validation error
    Evidence: Test output captured
  ```

  **Commit**: YES
  - Message: `fix(acli): parse listLinks response with Zod schema`
  - Files: `src/core/acli.ts`
  - Pre-commit: `deno test tests/acli_test.ts`

---

- [x] 4. Add checkAuthStatus function

  **What to do**:
  - Add `checkAuthStatus()` function to `src/core/acli.ts`
  - Run `acli auth status` command
  - Parse output: check for `✓ Authenticated` or `✗ Error`
  - Return `{ authenticated: boolean; message?: string }`

  **Must NOT do**:
  - Modify `AcliRunner` interface
  - Add caching of auth status
  - Add retry logic

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Simple function addition with clear behavior
  - **Skills**: `[]`
    - No special skills needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 1)
  - **Blocks**: Task 7
  - **Blocked By**: None

  **References**:

  **Pattern References**:
  - `src/core/acli.ts:35-44` - `checkAcliAvailable()` pattern for similar status check function

  **WHY Each Reference Matters**:
  - `checkAcliAvailable()` shows the exact pattern to follow for status-check functions

  **Auth Status Output** (from user):
  ```bash
  # Success
  ✓ Authenticated
    Site: apploft.jira.com
  
  # Failure  
  ✗ Error: unauthorized: use 'acli auth login' to authenticate
  ```

  **Detection Logic**:
  - Check if stdout contains `✓ Authenticated` → authenticated
  - Check if stdout/stderr contains `✗ Error` or `unauthorized` → not authenticated

  **Acceptance Criteria**:

  **RED Phase**:
  - [ ] Create test file `tests/auth_test.ts` with tests for:
    - `checkAuthStatus returns authenticated=true when logged in`
    - `checkAuthStatus returns authenticated=false when not logged in`
    - `checkAuthStatus returns message with site info when authenticated`
  - [ ] `deno test tests/auth_test.ts` → FAIL

  **GREEN Phase**:
  - [ ] Add `checkAuthStatus()` to `src/core/acli.ts`
  - [ ] `deno test tests/auth_test.ts` → PASS

  **Agent-Executed QA Scenarios**:

  ```
  Scenario: Auth status returns true when authenticated
    Tool: Bash (deno test)
    Preconditions: None
    Steps:
      1. Mock returns stdout: "✓ Authenticated\n  Site: test.jira.com"
      2. Call: checkAuthStatus(mockRunner)
      3. Assert: result.authenticated === true
    Expected Result: Authenticated status detected
    Evidence: Test output captured

  Scenario: Auth status returns false when unauthorized
    Tool: Bash (deno test)
    Preconditions: None
    Steps:
      1. Mock returns stderr: "✗ Error: unauthorized: use 'acli auth login'"
      2. Call: checkAuthStatus(mockRunner)
      3. Assert: result.authenticated === false
      4. Assert: result.message contains "acli auth login"
    Expected Result: Unauthenticated status detected with helpful message
    Evidence: Test output captured
  ```

  **Commit**: YES
  - Message: `feat(acli): add checkAuthStatus function for auth verification`
  - Files: `src/core/acli.ts`, `tests/auth_test.ts`
  - Pre-commit: `deno test tests/auth_test.ts`

---

- [ ] 5. Add Zod validation to getIssue

  **What to do**:
  - Create `AcliIssueResponseSchema` in `src/core/schemas.ts`
  - Update `getIssue()` in `src/core/acli.ts` to use Zod validation
  - Ensure validation errors show which field failed

  **Must NOT do**:
  - Change `IssueData` type
  - Change function signature

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Apply same pattern as Task 3
  - **Skills**: `[]`
    - No special skills needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with Task 6)
  - **Blocks**: None
  - **Blocked By**: Task 2

  **References**:

  **Pattern References**:
  - `src/core/acli.ts:104-117` - Current `getIssue()` implementation
  - `src/core/acli.ts:145-158` (after Task 3) - `listLinks()` Zod pattern to follow

  **API/Type References**:
  - `src/types.ts:22-31` - `IssueData` type that schema must match

  **WHY Each Reference Matters**:
  - `getIssue()` is the code to modify
  - `IssueData` type defines required/optional fields for schema

  **Acceptance Criteria**:

  **RED Phase**:
  - [ ] Add test: `getIssue validates response with Zod`
  - [ ] Add test: `getIssue shows field name in validation error`
  - [ ] `deno test tests/acli_test.ts --filter "validates response"` → FAIL

  **GREEN Phase**:
  - [ ] Add `AcliIssueResponseSchema` to `src/core/schemas.ts`
  - [ ] Update `getIssue()` to use Zod validation
  - [ ] `deno test tests/acli_test.ts --filter "validates response"` → PASS

  **Agent-Executed QA Scenarios**:

  ```
  Scenario: getIssue validates and parses response
    Tool: Bash (deno test)
    Preconditions: Task 2 complete
    Steps:
      1. Mock returns valid IssueData JSON
      2. Call: getIssue("TEST-123", mockRunner)
      3. Assert: Returns IssueData object
    Expected Result: Valid response parsed
    Evidence: Test output captured

  Scenario: getIssue shows field name on validation error
    Tool: Bash (deno test)
    Preconditions: Task 2 complete
    Steps:
      1. Mock returns: { "key": "TEST-123" } (missing required fields)
      2. Call: getIssue("TEST-123", mockRunner)
      3. Assert: Error contains "summary" or other missing field name
    Expected Result: Clear validation error
    Evidence: Test output captured
  ```

  **Commit**: YES (groups with Task 6)
  - Message: `feat(acli): add Zod validation to getIssue`
  - Files: `src/core/schemas.ts`, `src/core/acli.ts`
  - Pre-commit: `deno test tests/acli_test.ts`

---

- [x] 6. Update existing test mocks to use real ACLI format

  **What to do**:
  - Update `tests/acli_test.ts` mocks for `listLinks` tests
  - Change from direct array to `{ issueLinks: [...] }` format
  - Update field names: `outKey` → `outwardIssueKey`, `type` → `typeName`
  - Update mocks in other test files that mock listLinks

  **Must NOT do**:
  - Change test assertions (only mock data format)
  - Remove any tests

  **Recommended Agent Profile**:
  - **Category**: `quick`
    - Reason: Mechanical find-and-replace in test files
  - **Skills**: `[]`
    - No special skills needed

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with Task 5)
  - **Blocks**: Task 7
  - **Blocked By**: Task 3

  **References**:

  **Pattern References**:
  - `tests/acli_test.ts:187-204` - Current listLinks tests with WRONG mock format
  - `tests/diff_command_test.ts:51-53` - MockRunner with links
  - `tests/pull_test.ts:113-120` - Another file with link mocks

  **WHY Each Reference Matters**:
  - These are the exact test files with mocks that need format updates

  **Current Mock** (WRONG):
  ```typescript
  const mockLinks = [
    { id: "10001", outKey: "TEST-123", inKey: "TEST-456", type: "Blocks" }
  ];
  ```

  **Target Mock** (CORRECT):
  ```typescript
  const mockResponse = {
    issueLinks: [
      { id: "10001", outwardIssueKey: "TEST-456", typeName: "Blocks" }
    ]
  };
  ```

  **Acceptance Criteria**:

  - [ ] Update mock format in `tests/acli_test.ts:188-195`
  - [ ] Update mock format in `tests/diff_command_test.ts` where links are mocked
  - [ ] Update mock format in `tests/pull_test.ts` where links are mocked
  - [ ] `deno task test` → ALL PASS (including existing listLinks tests)

  **Agent-Executed QA Scenarios**:

  ```
  Scenario: All existing listLinks tests pass with new format
    Tool: Bash (deno test)
    Preconditions: Tasks 1-3 complete
    Steps:
      1. Run: deno test tests/acli_test.ts --filter "listLinks"
      2. Assert: All listLinks tests pass
      3. Assert: No test failures
    Expected Result: Existing tests work with new mock format
    Evidence: Test output captured

  Scenario: Integration tests pass with new format
    Tool: Bash (deno test)
    Preconditions: Tasks 1-3 complete
    Steps:
      1. Run: deno test tests/diff_command_test.ts
      2. Run: deno test tests/pull_test.ts
      3. Assert: All tests pass
    Expected Result: All dependent tests work
    Evidence: Test output captured
  ```

  **Commit**: YES
  - Message: `test: update mock format to match real ACLI response`
  - Files: `tests/acli_test.ts`, `tests/diff_command_test.ts`, `tests/pull_test.ts`
  - Pre-commit: `deno task test`

---

- [ ] 7. Integrate auth checks into commands

  **What to do**:
  - Add auth check to `diff.ts`, `push.ts`, `pull.ts`
  - Check auth BEFORE `checkAcliAvailable()`
  - On auth failure: print helpful message to stderr, exit with code 1

  **Must NOT do**:
  - Add auth check to `create.ts`
  - Add `--skip-auth` flag
  - Cache auth status

  **Recommended Agent Profile**:
  - **Category**: `unspecified-low`
    - Reason: Touches 3 files with same pattern
  - **Skills**: `[]`
    - No special skills needed

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 4 (final)
  - **Blocks**: None (final task)
  - **Blocked By**: Tasks 4, 6

  **References**:

  **Pattern References**:
  - `src/cli/commands/diff.ts:27-29` - Where to add auth check (before checkAcliAvailable)
  - `src/cli/commands/push.ts:21-24` - Same location in push
  - `src/cli/commands/pull.ts:28-31` - Same location in pull

  **WHY Each Reference Matters**:
  - These are the exact lines where auth check should be inserted (before ACLI available check)

  **Integration Pattern**:
  ```typescript
  import { checkAuthStatus, checkAcliAvailable } from "../../core/acli.ts";
  
  // At start of command execution:
  const authStatus = await checkAuthStatus(runner);
  if (!authStatus.authenticated) {
    console.error("Not authenticated. Run 'acli auth login' to authenticate.");
    Deno.exit(1);
  }
  
  const available = await checkAcliAvailable(runner);
  // ... rest of command
  ```

  **Error Message** (from user requirement):
  ```
  Not authenticated. Run 'acli auth login' to authenticate.
  ```

  **Acceptance Criteria**:

  **RED Phase**:
  - [ ] Add tests for each command:
    - `diff command exits with error when not authenticated`
    - `push command exits with error when not authenticated`
    - `pull command exits with error when not authenticated`
  - [ ] Tests should mock `checkAuthStatus` to return `{ authenticated: false }`
  - [ ] Assert: stderr contains "Not authenticated"
  - [ ] `deno test --filter "not authenticated"` → FAIL

  **GREEN Phase**:
  - [ ] Add auth check to `diff.ts`
  - [ ] Add auth check to `push.ts`
  - [ ] Add auth check to `pull.ts`
  - [ ] `deno test --filter "not authenticated"` → PASS

  **Agent-Executed QA Scenarios**:

  ```
  Scenario: diff command fails when not authenticated
    Tool: Bash (deno test)
    Preconditions: Task 4 complete
    Steps:
      1. Mock checkAuthStatus returns: { authenticated: false }
      2. Call: executeDiffCommand("test.md", mockRunner)
      3. Assert: Error thrown or exit code 1
      4. Assert: Message contains "Not authenticated"
    Expected Result: Clear auth error before any ACLI operations
    Evidence: Test output captured

  Scenario: push command fails when not authenticated
    Tool: Bash (deno test)
    Preconditions: Task 4 complete
    Steps:
      1. Mock checkAuthStatus returns: { authenticated: false }
      2. Call: pushAction({ yes: true }, "test.md", mockRunner)
      3. Assert: Error thrown
      4. Assert: Message contains "Not authenticated"
    Expected Result: Clear auth error
    Evidence: Test output captured

  Scenario: pull command fails when not authenticated
    Tool: Bash (deno test)
    Preconditions: Task 4 complete
    Steps:
      1. Mock checkAuthStatus returns: { authenticated: false }
      2. Call pull action with mockRunner
      3. Assert: Error thrown
      4. Assert: Message contains "Not authenticated"
    Expected Result: Clear auth error
    Evidence: Test output captured

  Scenario: Commands proceed when authenticated
    Tool: Bash (deno test)
    Preconditions: Task 4 complete
    Steps:
      1. Mock checkAuthStatus returns: { authenticated: true }
      2. Mock other ACLI calls to succeed
      3. Call: executeDiffCommand("test.md", mockRunner)
      4. Assert: No auth error
      5. Assert: Command proceeds to normal execution
    Expected Result: Auth check passes, command runs
    Evidence: Test output captured
  ```

  **Commit**: YES
  - Message: `feat(cli): add auth check before ACLI operations`
  - Files: `src/cli/commands/diff.ts`, `src/cli/commands/push.ts`, `src/cli/commands/pull.ts`, `tests/diff_command_test.ts`, `tests/push_test.ts`, `tests/pull_test.ts`
  - Pre-commit: `deno task test`

---

## Commit Strategy

| After Task | Message | Files | Verification |
|------------|---------|-------|--------------|
| 1 | `feat(deps): add zod for ACLI response validation` | deno.json, tests/zod_import_test.ts | deno test tests/zod_import_test.ts |
| 2 | `feat(acli): add Zod schemas for ACLI response validation` | src/core/schemas.ts, tests/schemas_test.ts | deno test tests/schemas_test.ts |
| 3 | `fix(acli): parse listLinks response with Zod schema` | src/core/acli.ts | deno test tests/acli_test.ts |
| 4 | `feat(acli): add checkAuthStatus function` | src/core/acli.ts, tests/auth_test.ts | deno test tests/auth_test.ts |
| 5+6 | `feat(acli): add Zod validation to getIssue + update test mocks` | schemas.ts, acli.ts, test files | deno task test |
| 7 | `feat(cli): add auth check before ACLI operations` | commands/*.ts, tests | deno task test |

---

## Success Criteria

### Verification Commands
```bash
# All tests pass
deno task test
# Expected: X tests passed, 0 failures

# Type check passes
deno task check  
# Expected: no errors

# Lint passes
deno task lint
# Expected: no warnings

# Specific verification: listLinks handles new format
deno test tests/acli_test.ts --filter "listLinks"
# Expected: all listLinks tests pass

# Specific verification: auth check works
deno test tests/auth_test.ts
# Expected: all auth tests pass
```

### Final Checklist
- [ ] All "Must Have" present:
  - [ ] Zod schemas for listLinks and getIssue
  - [ ] Field transformation working
  - [ ] checkAuthStatus function
  - [ ] Auth checks in diff/push/pull
  - [ ] Updated test mocks
- [ ] All "Must NOT Have" absent:
  - [ ] LinkInfo type NOT changed
  - [ ] No inward link handling
  - [ ] No Zod on non-JSON functions
  - [ ] No AcliRunner changes
  - [ ] No auth in create command
- [ ] All tests pass
- [ ] Type check passes
- [ ] Lint passes
