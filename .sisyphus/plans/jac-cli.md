# jac (Jira-As-Code) CLI Tool

## TL;DR

> **Quick Summary**: Build a Deno CLI tool `jac` that syncs Jira work items with local markdown files. Uses Atlassian ACLI for Jira operations, converting markdown body to/from ADF format for proper rendering.
> 
> **Deliverables**:
> - `jac create file.md` - Create Jira issue from markdown, update frontmatter with key
> - `jac push file.md` - Push local changes to Jira (with confirmation)
> - `jac pull file.md` - Pull Jira changes to local (with confirmation)
> - `jac diff file.md` - Show field-level differences
> 
> **Estimated Effort**: Medium (3-5 days)
> **Parallel Execution**: YES - 2 waves
> **Critical Path**: Config/Types → ACLI Wrapper → Markdown Parser → Commands

---

## Context

### Original Request
Build a CLI tool to sync Jira work items with markdown files. Use Atlassian ACLI for Jira interaction. Support title, body (markdown→ADF), and issue links. Config file `.jira-as-code.json` stores project and issue type for creation.

### Interview Summary
**Key Discussions**:
- **Runtime**: Deno (not Node.js)
- **CLI Framework**: Cliffy v1.0.0-rc.8
- **ACLI Wrapper**: Shell out to `acli` commands (auth delegated to ACLI)
- **Body Format**: Convert markdown ↔ ADF for proper Jira rendering
- **Single file ops**: No batch operations
- **Confirmations**: Prompt before destructive push/pull (--yes to skip)

**Research Findings**:
- ACLI commands: `workitem create/edit/view`, `workitem link create/list/delete`
- `@std/front-matter`: Extract frontmatter, but needs `@std/yaml` for serialization
- `md-to-adf` / `adf-to-md`: npm packages for bidirectional conversion (via Deno npm compat)
- Link deletion requires link ID (not issue keys) - must list first, then delete by ID

### Metis Review
**Identified Gaps** (addressed):
- Markdown→ADF conversion: User chose to convert (added npm packages)
- File naming after create: Keep original, update frontmatter
- Missing key on push: Error and exit
- Links on pull: Sync all links to local frontmatter
- Link ID resolution: Must call `link list` before `link delete`
- ACLI availability check: Verify ACLI installed/authed at startup

---

## Work Objectives

### Core Objective
Create a single-file CLI tool that maintains bidirectional sync between local markdown files and Jira issues, preserving markdown formatting through ADF conversion.

### Concrete Deliverables
- `main.ts` - Entry point
- `src/cli/mod.ts` - Cliffy CLI setup
- `src/cli/commands/{create,push,pull,diff}.ts` - Command implementations
- `src/core/acli.ts` - ACLI subprocess wrapper
- `src/core/config.ts` - Config file finder/parser
- `src/core/markdown.ts` - Frontmatter parse/serialize
- `src/core/adf.ts` - Markdown ↔ ADF conversion
- `src/core/links.ts` - Link type mapping
- `src/core/diff.ts` - Field-level comparison
- `src/types.ts` - Shared type definitions
- `deno.json` - Project configuration
- Unit tests for all core modules

### Definition of Done
- [ ] `deno task jac create test.md` creates issue in Jira (when using RealAcliRunner with configured ACLI)
- [ ] `deno task jac push test.md` updates Jira with local content (when using RealAcliRunner)
- [ ] `deno task jac pull test.md` updates local with Jira content (when using RealAcliRunner)
- [ ] `deno task jac diff test.md` shows field-level differences (when using RealAcliRunner)
- [ ] All tests pass: `deno test` (using MockAcliRunner, no real ACLI required)
- [ ] TypeScript: No type errors with `deno check`

### Must Have
- Config file search (cwd upward to root)
- Frontmatter with: key, title, blocks, is_blocked_by, relates_to, duplicates
- Markdown body → ADF conversion for Jira rendering
- ADF → Markdown conversion for pull operations
- Confirmation prompts for push/pull (--yes to skip)
- Non-zero exit on errors
- ACLI availability check at startup

### Must NOT Have (Guardrails)
- Batch operations (no `jac push *.md`)
- Status transitions
- Comments sync
- Attachments
- Custom fields (only title, body, links)
- Auto-file detection (must specify file explicitly)
- Interactive TUI/editor
- Publishing to deno.land/x

---

## Verification Strategy

> **UNIVERSAL RULE: ZERO HUMAN INTERVENTION**
>
> ALL tasks in this plan MUST be verifiable WITHOUT any human action.
> This is NOT conditional — it applies to EVERY task, regardless of test strategy.

### ACLI Mocking Strategy (CRITICAL for automated verification)

**Problem**: Commands 9-12 require ACLI which needs authentication and a real Jira instance.

**Solution**: Dependency Injection for ACLI wrapper

The `src/core/acli.ts` module MUST be designed with dependency injection:

```typescript
// Interface for ACLI operations
export interface AcliRunner {
  runAcli(args: string[]): Promise<{ stdout: string; stderr: string; code: number }>;
}

// Real implementation (production)
export class RealAcliRunner implements AcliRunner {
  async runAcli(args: string[]): Promise<...> {
    // Uses Deno.Command to call actual acli
  }
}

// Mock implementation (tests)
export class MockAcliRunner implements AcliRunner {
  responses: Map<string, { stdout: string; stderr: string; code: number }>;
  
  async runAcli(args: string[]): Promise<...> {
    // Returns pre-configured mock responses
  }
}

// All ACLI functions accept optional runner parameter
export async function createIssue(
  project: string, 
  type: string, 
  summary: string, 
  descriptionFile: string,
  runner: AcliRunner = new RealAcliRunner()
): Promise<string> { ... }
```

**Test Categories**:
1. **Unit tests** (Tasks 2-7): Pure logic, no ACLI needed
2. **ACLI wrapper tests** (Task 4): Use MockAcliRunner with canned responses
3. **Command tests** (Tasks 9-12): Use MockAcliRunner, test command logic in isolation
4. **Integration tests** (Task 13): Use MockAcliRunner for automated CI; optionally test against real ACLI when `ACLI_INTEGRATION=true` env is set

**Confirmation prompts**: All command tests MUST use `--yes` flag to bypass interactive prompts.

### Test Decision
- **Infrastructure exists**: NO (greenfield project)
- **Automated tests**: YES (TDD with Deno built-in testing)
- **Framework**: `deno test` (built-in)
- **ACLI Strategy**: MockAcliRunner for all automated tests

### If TDD Enabled

Each TODO follows RED-GREEN-REFACTOR:

**Task Structure:**
1. **RED**: Write failing test first
   - Test file: `tests/{module}_test.ts`
   - Test command: `deno test tests/{module}_test.ts`
   - Expected: FAIL (test exists, implementation doesn't)
2. **GREEN**: Implement minimum code to pass
   - Command: `deno test tests/{module}_test.ts`
   - Expected: PASS
3. **REFACTOR**: Clean up while keeping green
   - Command: `deno test`
   - Expected: PASS (all tests)

### Agent-Executed QA Scenarios (MANDATORY — ALL tasks)

**Verification Tool by Deliverable Type:**

| Type | Tool | How Agent Verifies |
|------|------|-------------------|
| **CLI Commands** | Bash (deno task) | Run command, capture stdout/stderr, assert exit code and output |
| **Unit Tests** | Bash (deno test) | Run tests, assert all pass |
| **Type Checking** | Bash (deno check) | Run type checker, assert no errors |

---

## Execution Strategy

### Parallel Execution Waves

```
Wave 1 (Start Immediately):
├── Task 1: Project setup (deno.json, types, structure)
├── Task 2: Config loader (find and parse .jira-as-code.json)
└── Task 3: Markdown parser/serializer (frontmatter handling)

Wave 2 (After Wave 1):
├── Task 4: ACLI wrapper (subprocess execution)
├── Task 5: ADF conversion (md↔adf via npm packages)
└── Task 6: Links module (type mapping, ID resolution)

Wave 3 (After Wave 2):
├── Task 7: Diff module (field-level comparison)
└── Task 8: CLI setup (Cliffy commands structure)

Wave 4 (After Wave 3):
├── Task 9: jac create command
├── Task 10: jac push command
├── Task 11: jac pull command
└── Task 12: jac diff command

Wave 5 (After Wave 4):
└── Task 13: Integration tests & final polish

Critical Path: Task 1 → Task 4 → Task 9 → Task 10
```

### Dependency Matrix

| Task | Depends On | Blocks | Can Parallelize With |
|------|------------|--------|---------------------|
| 1 | None | 2,3,4,5,6,7,8 | None |
| 2 | 1 | 9,10,11,12 | 3 |
| 3 | 1 | 9,10,11,12 | 2 |
| 4 | 1 | 9,10,11,12 | 5,6 |
| 5 | 1 | 9,10,11 | 4,6 |
| 6 | 1 | 9,10,11,12 | 4,5 |
| 7 | 1 | 12 | 8 |
| 8 | 1 | 9,10,11,12 | 7 |
| 9 | 2,3,4,5,6,8 | 13 | 10,11,12 |
| 10 | 2,3,4,5,6,8 | 13 | 9,11,12 |
| 11 | 2,3,4,5,6,8 | 13 | 9,10,12 |
| 12 | 2,3,4,5,6,7,8 | 13 | 9,10,11 |
| 13 | 9,10,11,12 | None | None |

---

## TODOs

- [x] 1. Project Setup and Type Definitions

  **What to do**:
  - Create `deno.json` with:
    - Imports for Cliffy, @std/front-matter, @std/yaml, npm:md-to-adf, npm:adf-to-md
    - **Tasks section including `jac` task**: `"jac": "deno run -A main.ts"` (CRITICAL: needed for Task 8+ verification)
    - Other tasks: `test`, `check`, `lint`
  - Create directory structure: `src/cli/commands/`, `src/core/`, `tests/`
  - Create `src/types.ts` with interfaces for Config, IssueData, LinkData, FrontMatter, **AcliRunner interface**
  - Create `main.ts` entry point (stub)

  **Must NOT do**:
  - Don't add dependencies not needed for v1
  - Don't create documentation files

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []
    - Basic file structure creation, no specialized domain

  **Parallelization**:
  - **Can Run In Parallel**: NO (must complete first)
  - **Parallel Group**: Wave 1 (starter)
  - **Blocks**: Tasks 2-8
  - **Blocked By**: None

  **References**:
  - Cliffy docs: `https://cliffy.io/docs@v1.0.0-rc.8/command`
  - Deno std front-matter: `https://jsr.io/@std/front-matter`
  - md-to-adf: `https://www.npmjs.com/package/md-to-adf`
  - adf-to-md: `https://www.npmjs.com/package/adf-to-md`

  **Acceptance Criteria**:

  ```
  Scenario: Project structure created correctly
    Tool: Bash
    Steps:
      1. ls -la deno.json src/types.ts main.ts
      2. Assert: All files exist (exit code 0)
      3. deno check main.ts
      4. Assert: No type errors (exit code 0)
      5. grep '"jac"' deno.json
      6. Assert: jac task is defined in deno.json
    Expected Result: Project compiles without errors and jac task exists
    Evidence: deno check output, deno.json content
  ```

  **Commit**: YES
  - Message: `feat(init): setup deno project with types and structure`
  - Files: `deno.json`, `main.ts`, `src/types.ts`, `src/cli/mod.ts`, `src/core/.gitkeep`

---

- [ ] 2. Config File Loader

  **What to do**:
  - Create `src/core/config.ts`
  - Implement `findConfig(startDir: string): string | null` - searches cwd upward for `.jira-as-code.json`
  - Implement `loadConfig(path: string): Config` - parses JSON, validates required fields
  - Config shape: `{ project: string, issueType: string, markdownDir?: string }`
  - Throw descriptive errors for: not found, invalid JSON, missing required fields
  - Create `tests/config_test.ts` with unit tests

  **Must NOT do**:
  - Don't support YAML config (only JSON)
  - Don't auto-create config if missing

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 3)
  - **Blocks**: Tasks 9, 10, 11, 12
  - **Blocked By**: Task 1

  **References**:
  - Pattern reference: confluence-md config approach (search upward)
  - Deno fs API: `Deno.readTextFile`, `Deno.stat`

  **Acceptance Criteria**:

  **TDD Tests:**
  - [ ] Test file created: tests/config_test.ts
  - [ ] Tests cover: findConfig returns path when found, null when not found
  - [ ] Tests cover: loadConfig parses valid JSON
  - [ ] Tests cover: loadConfig throws on missing project field
  - [ ] `deno test tests/config_test.ts` → PASS

  ```
  Scenario: Config found in current directory
    Tool: Bash
    Steps:
      1. echo '{"project":"TEST","issueType":"Task"}' > /tmp/jac-test/.jira-as-code.json
      2. Run findConfig("/tmp/jac-test")
      3. Assert: Returns "/tmp/jac-test/.jira-as-code.json"
    Expected Result: Config path returned
    
  Scenario: Config found in parent directory
    Tool: Bash
    Steps:
      1. mkdir -p /tmp/jac-test/subdir
      2. echo '{"project":"TEST","issueType":"Task"}' > /tmp/jac-test/.jira-as-code.json
      3. Run findConfig("/tmp/jac-test/subdir")
      4. Assert: Returns "/tmp/jac-test/.jira-as-code.json"
    Expected Result: Parent config found
    
  Scenario: Config not found returns null
    Tool: Bash
    Steps:
      1. Run findConfig("/tmp/empty-dir")
      2. Assert: Returns null
    Expected Result: Null when not found
  ```

  **Commit**: YES
  - Message: `feat(config): add config file finder and loader`
  - Files: `src/core/config.ts`, `tests/config_test.ts`

---

- [ ] 3. Markdown Parser and Serializer

  **What to do**:
  - Create `src/core/markdown.ts`
  - Implement `parseMarkdown(content: string): { frontMatter: FrontMatter, body: string }`
  - Implement `serializeMarkdown(frontMatter: FrontMatter, body: string): string`
  - Use `@std/front-matter/yaml` for extraction
  - Use `@std/yaml` for serialization (stringify)
  - FrontMatter type: `{ key?: string, title: string, blocks?: string[], is_blocked_by?: string[], relates_to?: string[], duplicates?: string[] }`
  - Handle missing frontmatter gracefully (error with clear message)
  - Create `tests/markdown_test.ts` with roundtrip tests

  **Must NOT do**:
  - Don't validate Jira key format
  - Don't auto-create frontmatter for files without it

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 1 (with Task 2)
  - **Blocks**: Tasks 9, 10, 11, 12
  - **Blocked By**: Task 1

  **References**:
  - @std/front-matter: `https://jsr.io/@std/front-matter`
  - @std/yaml: `https://jsr.io/@std/yaml`

  **Acceptance Criteria**:

  **TDD Tests:**
  - [ ] Test file created: tests/markdown_test.ts
  - [ ] Tests cover: parseMarkdown extracts frontmatter and body
  - [ ] Tests cover: serializeMarkdown produces valid markdown
  - [ ] Tests cover: roundtrip (parse→serialize→parse) preserves data
  - [ ] `deno test tests/markdown_test.ts` → PASS

  ```
  Scenario: Parse markdown with frontmatter
    Tool: Bash
    Steps:
      1. Create test file with frontmatter (key, title, blocks)
      2. Call parseMarkdown(content)
      3. Assert: frontMatter.title equals expected
      4. Assert: frontMatter.blocks is array with expected values
      5. Assert: body contains expected content
    Expected Result: Frontmatter and body correctly separated
    
  Scenario: Roundtrip preserves data
    Tool: Bash
    Steps:
      1. Parse markdown with all fields
      2. Serialize back
      3. Parse again
      4. Assert: Original equals final
    Expected Result: No data loss in roundtrip
  ```

  **Commit**: YES
  - Message: `feat(markdown): add frontmatter parser and serializer`
  - Files: `src/core/markdown.ts`, `tests/markdown_test.ts`

---

- [ ] 4. ACLI Wrapper Module

  **What to do**:
  - Create `src/core/acli.ts`
  - **CRITICAL: Implement with Dependency Injection pattern** (see Verification Strategy):
    - Create `AcliRunner` interface with `runAcli(args: string[]): Promise<AcliResult>` method
    - Create `RealAcliRunner` class that uses `Deno.Command` to call actual `acli`
    - Create `MockAcliRunner` class for testing with configurable responses
    - Export a default runner instance but allow injection in all functions
  - Implement `checkAcliAvailable(runner?): Promise<boolean>` - runs `which acli` or equivalent
  - Implement specific wrappers (all accept optional `runner` parameter):
    - `createIssue(project, type, summary, descriptionFile, runner?): Promise<string>` (returns key)
    - `editIssue(key, summary?, descriptionFile?, runner?): Promise<void>`
    - `getIssue(key, runner?): Promise<IssueData>` (JSON parsed)
    - `createLink(outKey, inKey, type, runner?): Promise<void>`
    - `listLinks(key, runner?): Promise<LinkInfo[]>`
    - `deleteLink(linkId: string, runner?): Promise<void>`
  - Parse ACLI JSON output where applicable
  - Throw on non-zero exit codes with stderr message
  - Create `tests/acli_test.ts` with **MockAcliRunner-based tests** (no real ACLI needed)

  **Must NOT do**:
  - Don't implement auth handling (ACLI does this)
  - Don't retry failed commands
  - Don't require real ACLI for unit tests

  **Recommended Agent Profile**:
  - **Category**: `unspecified-low`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Tasks 5, 6)
  - **Blocks**: Tasks 9, 10, 11, 12
  - **Blocked By**: Task 1

  **References**:
  - ACLI docs: `https://developer.atlassian.com/cloud/acli/reference/commands/`
  - Deno.Command: `https://deno.land/api?s=Deno.Command`
  - ACLI workitem create: `--summary, --project, --type, --description-file`
  - ACLI workitem edit: `--key, --summary, --description-file`
  - ACLI workitem view: `<key> --json`
  - ACLI workitem link create: `--out, --in, --type`
  - ACLI workitem link list: `--key, --json`
  - ACLI workitem link delete: `--id`
  - DI pattern: See "ACLI Mocking Strategy" in Verification Strategy section

  **Acceptance Criteria**:

  **TDD Tests (using MockAcliRunner):**
  - [ ] Test file created: tests/acli_test.ts
  - [ ] Tests use MockAcliRunner, NOT real ACLI subprocess
  - [ ] Tests cover: checkAcliAvailable returns boolean based on mock response
  - [ ] Tests cover: createIssue extracts key from mocked output
  - [ ] Tests cover: getIssue parses mocked JSON response
  - [ ] Tests cover: error handling when mock returns non-zero exit code
  - [ ] `deno test tests/acli_test.ts` → PASS (no real ACLI required)

  ```
  Scenario: ACLI wrapper uses MockAcliRunner in tests
    Tool: Bash
    Preconditions: MockAcliRunner configured with canned responses
    Steps:
      1. Create MockAcliRunner with response for "workitem view TEST-1 --json"
      2. Call getIssue("TEST-1", mockRunner)
      3. Assert: Returns parsed IssueData from mock response
      4. Assert: No actual subprocess was spawned
    Expected Result: Test passes without real ACLI
    
  Scenario: Error handling with mocked failure
    Tool: Bash
    Steps:
      1. Create MockAcliRunner that returns { code: 1, stderr: "Auth failed" }
      2. Call createIssue(..., mockRunner)
      3. Assert: Throws error with "Auth failed" message
    Expected Result: Error properly propagated from mock
  ```

  **Commit**: YES
  - Message: `feat(acli): add ACLI subprocess wrapper`
  - Files: `src/core/acli.ts`, `tests/acli_test.ts`

---

- [ ] 5. ADF Conversion Module

  **What to do**:
  - Create `src/core/adf.ts`
  - Implement `markdownToAdf(markdown: string): object` using npm:md-to-adf
  - Implement `adfToMarkdown(adf: object): string` using npm:adf-to-md
  - Handle edge cases: empty string, null/undefined ADF
  - Create `tests/adf_test.ts` with conversion tests

  **Must NOT do**:
  - Don't implement custom ADF parsing
  - Don't handle ADF features not supported by markdown (panels, etc.) - let library handle

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Tasks 4, 6)
  - **Blocks**: Tasks 9, 10, 11
  - **Blocked By**: Task 1

  **References**:
  - md-to-adf: `https://www.npmjs.com/package/md-to-adf`
  - adf-to-md: `https://www.npmjs.com/package/adf-to-md`

  **Acceptance Criteria**:

  **TDD Tests:**
  - [ ] Test file created: tests/adf_test.ts
  - [ ] Tests cover: markdownToAdf converts basic markdown
  - [ ] Tests cover: adfToMarkdown converts basic ADF
  - [ ] Tests cover: roundtrip preserves core content (may lose some formatting)
  - [ ] `deno test tests/adf_test.ts` → PASS

  ```
  Scenario: Markdown to ADF converts headings and lists
    Tool: Bash
    Steps:
      1. Input: "# Heading\n\n- Item 1\n- Item 2"
      2. Call markdownToAdf(input)
      3. Assert: output.type === "doc"
      4. Assert: output.content contains heading node
      5. Assert: output.content contains bulletList node
    Expected Result: ADF structure contains expected nodes
    
  Scenario: ADF to Markdown converts back
    Tool: Bash
    Steps:
      1. Create ADF with paragraph and bold text
      2. Call adfToMarkdown(adf)
      3. Assert: output contains "**bold**" markdown syntax
    Expected Result: Markdown with formatting
  ```

  **Commit**: YES
  - Message: `feat(adf): add markdown to ADF bidirectional conversion`
  - Files: `src/core/adf.ts`, `tests/adf_test.ts`

---

- [ ] 6. Links Module

  **What to do**:
  - Create `src/core/links.ts`
  - Define link type mapping:
    - `blocks` → outward "Blocks"
    - `is_blocked_by` → inward "Blocks" (reversed direction)
    - `relates_to` → "Relates"
    - `duplicates` → outward "Duplicates"
    - `is_duplicated_by` → inward "Duplicates"
  - Implement `frontMatterToLinks(fm: FrontMatter, issueKey: string): LinkCommand[]`
  - Implement `linksToFrontMatter(links: JiraLink[], issueKey: string): Partial<FrontMatter>`
  - Implement `diffLinks(local: LinkCommand[], remote: JiraLink[]): { toAdd: LinkCommand[], toRemove: string[] }`
  - Create `tests/links_test.ts`

  **Must NOT do**:
  - Don't support custom link types
  - Don't validate that linked issues exist

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 2 (with Tasks 4, 5)
  - **Blocks**: Tasks 9, 10, 11, 12
  - **Blocked By**: Task 1

  **References**:
  - Jira link types: Blocks, Relates, Duplicates (standard types)

  **Acceptance Criteria**:

  **TDD Tests:**
  - [ ] Test file created: tests/links_test.ts
  - [ ] Tests cover: frontMatterToLinks converts blocks array to LinkCommands
  - [ ] Tests cover: is_blocked_by uses inward direction
  - [ ] Tests cover: linksToFrontMatter groups links by type
  - [ ] Tests cover: diffLinks identifies additions and removals
  - [ ] `deno test tests/links_test.ts` → PASS

  ```
  Scenario: Convert blocks frontmatter to link commands
    Tool: Bash
    Steps:
      1. Input: { blocks: ["PROJ-456", "PROJ-789"] }, issueKey: "PROJ-123"
      2. Call frontMatterToLinks(input, issueKey)
      3. Assert: Returns 2 LinkCommands
      4. Assert: First has outKey="PROJ-123", inKey="PROJ-456", type="Blocks"
    Expected Result: Correct link commands generated
  ```

  **Commit**: YES
  - Message: `feat(links): add issue link type mapping and diff`
  - Files: `src/core/links.ts`, `tests/links_test.ts`

---

- [ ] 7. Diff Module

  **What to do**:
  - Create `src/core/diff.ts`
  - Implement `diffIssues(local: IssueData, remote: IssueData): DiffResult`
  - DiffResult: `{ titleChanged: boolean, bodyChanged: boolean, linksAdded: string[], linksRemoved: string[] }`
  - Implement `formatDiff(diff: DiffResult): string` for human-readable output
  - Create `tests/diff_test.ts`

  **Must NOT do**:
  - Don't implement git-style unified diff
  - Don't diff non-supported fields

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with Task 8)
  - **Blocks**: Task 12
  - **Blocked By**: Task 1

  **References**:
  - Field-level diff only (title, body, links)

  **Acceptance Criteria**:

  **TDD Tests:**
  - [ ] Test file created: tests/diff_test.ts
  - [ ] Tests cover: diffIssues detects title change
  - [ ] Tests cover: diffIssues detects body change
  - [ ] Tests cover: diffIssues detects link additions/removals
  - [ ] Tests cover: formatDiff produces readable output
  - [ ] `deno test tests/diff_test.ts` → PASS

  ```
  Scenario: Detect title change
    Tool: Bash
    Steps:
      1. local: { title: "New Title", body: "Same", links: [] }
      2. remote: { title: "Old Title", body: "Same", links: [] }
      3. Call diffIssues(local, remote)
      4. Assert: result.titleChanged === true
      5. Assert: result.bodyChanged === false
    Expected Result: Only title flagged as changed
  ```

  **Commit**: YES
  - Message: `feat(diff): add field-level issue diff`
  - Files: `src/core/diff.ts`, `tests/diff_test.ts`

---

- [ ] 8. CLI Setup with Cliffy

  **What to do**:
  - Create `src/cli/mod.ts` with main Command setup
  - Add subcommands: `create`, `push`, `pull`, `diff`
  - Each command takes `<file>` argument
  - Add global `--yes` flag to skip confirmations
  - Add `--version` and `--help` (Cliffy built-in)
  - Implement confirmation prompt helper using `@cliffy/prompt`
  - Wire up to `main.ts`
  - Create stub command files in `src/cli/commands/`

  **Must NOT do**:
  - Don't implement command logic yet (just structure)
  - Don't add extra commands beyond create/push/pull/diff

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 3 (with Task 7)
  - **Blocks**: Tasks 9, 10, 11, 12
  - **Blocked By**: Task 1

  **References**:
  - Cliffy Command: `https://cliffy.io/docs@v1.0.0-rc.8/command`
  - Cliffy Prompt: `https://cliffy.io/docs@v1.0.0-rc.8/prompt`

  **Acceptance Criteria**:

  ```
  Scenario: CLI shows help
    Tool: Bash
    Steps:
      1. Run: deno task jac --help
      2. Assert: stdout contains "create"
      3. Assert: stdout contains "push"
      4. Assert: stdout contains "pull"
      5. Assert: stdout contains "diff"
    Expected Result: All commands listed in help
    
  Scenario: CLI shows version
    Tool: Bash
    Steps:
      1. Run: deno task jac --version
      2. Assert: stdout contains version number
    Expected Result: Version displayed
  ```

  **Commit**: YES
  - Message: `feat(cli): setup Cliffy command structure`
  - Files: `src/cli/mod.ts`, `src/cli/commands/*.ts`, `main.ts`

---

- [ ] 9. Implement `jac create` Command

  **What to do**:
  - Implement `src/cli/commands/create.ts`
  - **Accept optional `AcliRunner` parameter for testability** (default to RealAcliRunner)
  - Flow:
    1. Check ACLI available (using injected runner)
    2. Load config (find upward)
    3. Read and parse markdown file
    4. Verify no `key` in frontmatter (error if exists)
    5. Convert body markdown → ADF
    6. Write ADF to temp file
    7. Call ACLI: `workitem create --project X --type Y --summary "title" --description-file temp.json`
    8. Parse created issue key from output
    9. Create links using ACLI
    10. Update frontmatter with key
    11. Write file back
    12. Delete temp file
  - Add to CLI in mod.ts
  - **Create tests using MockAcliRunner** (no real Jira needed)

  **Must NOT do**:
  - Don't create issue if key already exists
  - Don't prompt for missing config (error instead)
  - Don't require real ACLI for tests

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with Tasks 10, 11, 12)
  - **Blocks**: Task 13
  - **Blocked By**: Tasks 2, 3, 4, 5, 6, 8

  **References**:
  - Pattern: `src/core/acli.ts:createIssue`
  - Pattern: `src/core/markdown.ts:parseMarkdown, serializeMarkdown`
  - Pattern: `src/core/adf.ts:markdownToAdf`
  - Pattern: `src/core/config.ts:findConfig, loadConfig`
  - Pattern: `src/core/links.ts:frontMatterToLinks`

  **Acceptance Criteria**:

  **TDD Tests (using MockAcliRunner):**
  - [ ] Test file created: tests/create_test.ts
  - [ ] Tests use MockAcliRunner with canned ACLI responses
  - [ ] Tests cover: successful creation updates frontmatter with key
  - [ ] Tests cover: error when key already exists
  - [ ] Tests cover: error when config not found
  - [ ] `deno test tests/create_test.ts` → PASS (no real ACLI required)

  ```
  Scenario: Create issue from markdown (MockAcliRunner)
    Tool: Bash
    Preconditions: MockAcliRunner returns "Created TEST-123", .jira-as-code.json exists
    Steps:
      1. Create test.md with title and body (no key)
      2. Run create command with MockAcliRunner injected
      3. Assert: Exit code 0
      4. Assert: stdout contains "Created" and issue key
      5. cat test.md | grep "^key:"
      6. Assert: frontmatter now contains key: TEST-123
    Expected Result: Issue created (mocked), frontmatter updated
    Evidence: test.md content after creation
    
  Scenario: Error when key already exists
    Tool: Bash
    Steps:
      1. Create test.md with key: PROJ-123 in frontmatter
      2. Run: deno task jac create test.md
      3. Assert: Exit code non-zero
      4. Assert: stderr contains "already has key"
    Expected Result: Command fails with clear error (no ACLI call made)
  ```

  **Commit**: YES
  - Message: `feat(create): implement jac create command`
  - Files: `src/cli/commands/create.ts`

---

- [ ] 10. Implement `jac push` Command

  **What to do**:
  - Implement `src/cli/commands/push.ts`
  - **Accept optional `AcliRunner` parameter for testability** (default to RealAcliRunner)
  - Flow:
    1. Check ACLI available (using injected runner)
    2. Load config
    3. Read and parse markdown file
    4. Verify `key` exists in frontmatter (error if missing)
    5. Prompt confirmation (unless --yes) - **ALL tests MUST use --yes**
    6. Convert body markdown → ADF
    7. Write ADF to temp file
    8. Call ACLI: `workitem edit --key X --summary "title" --description-file temp.json`
    9. Get current remote links: `workitem link list --key X --json`
    10. Diff local vs remote links
    11. Delete removed links (by ID)
    12. Create new links
    13. Clean up temp file
  - Handle errors gracefully with rollback info
  - **Create tests using MockAcliRunner** (no real Jira needed)

  **Must NOT do**:
  - Don't update if file has no key
  - Don't skip confirmation without --yes
  - Don't require real ACLI for tests

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with Tasks 9, 11, 12)
  - **Blocks**: Task 13
  - **Blocked By**: Tasks 2, 3, 4, 5, 6, 8

  **References**:
  - Pattern: `src/core/acli.ts:editIssue, listLinks, deleteLink, createLink`
  - Pattern: `src/core/links.ts:diffLinks, frontMatterToLinks`

  **Acceptance Criteria**:

  **TDD Tests (using MockAcliRunner, always --yes):**
  - [ ] Test file created: tests/push_test.ts
  - [ ] Tests use MockAcliRunner with canned ACLI responses
  - [ ] Tests ALWAYS use --yes flag to bypass confirmation
  - [ ] Tests cover: successful push calls editIssue with correct args
  - [ ] Tests cover: link diff correctly adds/removes links
  - [ ] Tests cover: error when key missing from frontmatter
  - [ ] `deno test tests/push_test.ts` → PASS (no real ACLI required)

  ```
  Scenario: Push updates Jira issue (MockAcliRunner)
    Tool: Bash
    Preconditions: MockAcliRunner configured, test.md has key: TEST-123
    Steps:
      1. Modify test.md title and body
      2. Run: deno task jac push test.md --yes (MUST use --yes)
      3. Assert: Exit code 0
      4. Assert: MockAcliRunner received editIssue call with key TEST-123
      5. Assert: stdout contains "Pushed"
    Expected Result: Jira issue updated (mocked)
    
  Scenario: Error when no key
    Tool: Bash
    Steps:
      1. Create test.md without key field
      2. Run: deno task jac push test.md --yes
      3. Assert: Exit code non-zero
      4. Assert: stderr contains "No key found"
    Expected Result: Clear error message (no ACLI call made)
  ```

  **Commit**: YES
  - Message: `feat(push): implement jac push command`
  - Files: `src/cli/commands/push.ts`

---

- [ ] 11. Implement `jac pull` Command

  **What to do**:
  - Implement `src/cli/commands/pull.ts`
  - **Accept optional `AcliRunner` parameter for testability** (default to RealAcliRunner)
  - Flow:
    1. Check ACLI available (using injected runner)
    2. Read and parse markdown file
    3. Verify `key` exists in frontmatter
    4. Prompt confirmation (unless --yes) - **ALL tests MUST use --yes**
    5. Get issue from Jira: `workitem view KEY --json`
    6. Get links from Jira: `workitem link list --key KEY --json`
    7. Convert ADF description → markdown
    8. Convert Jira links → frontmatter format
    9. Update frontmatter (preserve key, update title, links)
    10. Write file with new body
  - Preserve any custom frontmatter fields not managed by jac
  - **Create tests using MockAcliRunner** (no real Jira needed)

  **Must NOT do**:
  - Don't pull if file has no key
  - Don't skip confirmation without --yes
  - Don't require real ACLI for tests

  **Recommended Agent Profile**:
  - **Category**: `unspecified-high`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with Tasks 9, 10, 12)
  - **Blocks**: Task 13
  - **Blocked By**: Tasks 2, 3, 4, 5, 6, 8

  **References**:
  - Pattern: `src/core/acli.ts:getIssue, listLinks`
  - Pattern: `src/core/adf.ts:adfToMarkdown`
  - Pattern: `src/core/links.ts:linksToFrontMatter`

  **Acceptance Criteria**:

  **TDD Tests (using MockAcliRunner, always --yes):**
  - [ ] Test file created: tests/pull_test.ts
  - [ ] Tests use MockAcliRunner with canned ACLI responses (issue JSON, links JSON)
  - [ ] Tests ALWAYS use --yes flag to bypass confirmation
  - [ ] Tests cover: successful pull updates frontmatter and body
  - [ ] Tests cover: links from mock response converted to frontmatter
  - [ ] Tests cover: error when key missing from frontmatter
  - [ ] `deno test tests/pull_test.ts` → PASS (no real ACLI required)

  ```
  Scenario: Pull updates local file (MockAcliRunner)
    Tool: Bash
    Preconditions: MockAcliRunner returns issue JSON with title/body/links, test.md has key: TEST-123
    Steps:
      1. Run: deno task jac pull test.md --yes (MUST use --yes)
      2. Assert: Exit code 0
      3. Assert: stdout contains "Pulled"
      4. cat test.md
      5. Assert: Body contains content from mocked Jira response
    Expected Result: Local file updated from mock
    
  Scenario: Pull syncs links to frontmatter (MockAcliRunner)
    Tool: Bash
    Preconditions: MockAcliRunner link list returns blocks link to TEST-456
    Steps:
      1. Run: deno task jac pull test.md --yes
      2. grep "blocks:" test.md
      3. Assert: blocks field contains TEST-456
    Expected Result: Links synced from mock to frontmatter
  ```

  **Commit**: YES
  - Message: `feat(pull): implement jac pull command`
  - Files: `src/cli/commands/pull.ts`

---

- [ ] 12. Implement `jac diff` Command

  **What to do**:
  - Implement `src/cli/commands/diff.ts`
  - **Accept optional `AcliRunner` parameter for testability** (default to RealAcliRunner)
  - Flow:
    1. Check ACLI available (using injected runner)
    2. Read and parse markdown file
    3. Verify `key` exists in frontmatter
    4. Get issue from Jira: `workitem view KEY --json`
    5. Get links from Jira: `workitem link list --key KEY --json`
    6. Build local IssueData from markdown
    7. Build remote IssueData from Jira response
    8. Call diffIssues(local, remote)
    9. Format and print diff result
  - Exit code: 0 if no diff, 1 if differences found
  - **Create tests using MockAcliRunner** (no real Jira needed)

  **Must NOT do**:
  - Don't modify any files
  - Don't show full content (only changed/not changed)
  - Don't require real ACLI for tests

  **Recommended Agent Profile**:
  - **Category**: `quick`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: YES
  - **Parallel Group**: Wave 4 (with Tasks 9, 10, 11)
  - **Blocks**: Task 13
  - **Blocked By**: Tasks 2, 3, 4, 5, 6, 7, 8

  **References**:
  - Pattern: `src/core/diff.ts:diffIssues, formatDiff`
  - Pattern: `src/core/acli.ts:getIssue, listLinks`

  **Acceptance Criteria**:

  **TDD Tests (using MockAcliRunner):**
  - [ ] Test file created: tests/diff_test.ts (command tests, distinct from core diff module)
  - [ ] Tests use MockAcliRunner with canned ACLI responses
  - [ ] Tests cover: no diff when local matches mock remote
  - [ ] Tests cover: detects title change vs mock
  - [ ] Tests cover: detects link changes vs mock
  - [ ] `deno test tests/diff_command_test.ts` → PASS (no real ACLI required)

  ```
  Scenario: Diff shows no changes when in sync (MockAcliRunner)
    Tool: Bash
    Preconditions: MockAcliRunner returns issue matching local test.md
    Steps:
      1. Run: deno task jac diff test.md
      2. Assert: Exit code 0
      3. Assert: stdout contains "No differences"
    Expected Result: No diff when synced with mock
    
  Scenario: Diff shows title change (MockAcliRunner)
    Tool: Bash
    Preconditions: MockAcliRunner returns issue with different title than local
    Steps:
      1. Local test.md has title "New Title"
      2. MockAcliRunner returns title "Old Title"
      3. Run: deno task jac diff test.md
      4. Assert: Exit code 1
      5. Assert: stdout contains "Title: changed"
    Expected Result: Title change detected vs mock
    
  Scenario: Diff shows link changes (MockAcliRunner)
    Tool: Bash
    Preconditions: Local has link not in mock remote
    Steps:
      1. Add blocks: [TEST-999] to test.md
      2. MockAcliRunner returns no links
      3. Run: deno task jac diff test.md
      4. Assert: stdout contains "Links added: TEST-999"
    Expected Result: Link addition detected vs mock
  ```

  **Commit**: YES
  - Message: `feat(diff): implement jac diff command`
  - Files: `src/cli/commands/diff.ts`

---

- [ ] 13. Integration Tests and Final Polish

  **What to do**:
  - Create `tests/integration/` directory
  - Create `tests/integration/cli_test.ts` with end-to-end tests **using MockAcliRunner**
  - Test full workflows: create → push → pull → diff (all mocked)
  - **Optional**: Create `tests/integration/real_acli_test.ts` gated by `ACLI_INTEGRATION=true` env
    - These tests are SKIPPED by default in CI
    - Only run manually when user has real ACLI configured
  - Add deno task for running integration tests: `"test:integration": "deno test tests/integration/"`
  - Verify all `deno test` passes (with mocks only, no real ACLI)
  - Verify `deno check` has no errors
  - Verify `deno lint` passes
  - Update deno.json tasks: ensure `jac`, `test`, `test:integration`, `check`, `lint` are all present

  **Must NOT do**:
  - Don't add features not in spec
  - Don't create documentation (README)
  - Don't require real ACLI for default test suite

  **Recommended Agent Profile**:
  - **Category**: `unspecified-low`
  - **Skills**: []

  **Parallelization**:
  - **Can Run In Parallel**: NO
  - **Parallel Group**: Wave 5 (final)
  - **Blocks**: None
  - **Blocked By**: Tasks 9, 10, 11, 12

  **References**:
  - All command implementations
  - All core modules

  **Acceptance Criteria**:

  ```
  Scenario: All unit tests pass (mocked, no real ACLI)
    Tool: Bash
    Steps:
      1. Run: deno test
      2. Assert: Exit code 0
      3. Assert: All tests pass
      4. Assert: No test requires real ACLI (verify no network calls)
    Expected Result: 100% test pass rate without external dependencies
    
  Scenario: Type check passes
    Tool: Bash
    Steps:
      1. Run: deno check main.ts
      2. Assert: Exit code 0
    Expected Result: No type errors
    
  Scenario: Lint passes
    Tool: Bash
    Steps:
      1. Run: deno lint
      2. Assert: Exit code 0
    Expected Result: No lint errors
    
  Scenario: Integration test workflow (MockAcliRunner)
    Tool: Bash
    Preconditions: MockAcliRunner configured for full create→push→pull→diff flow
    Steps:
      1. Run: deno task test:integration
      2. Assert: Exit code 0
      3. Assert: All integration tests pass with mocked ACLI
    Expected Result: Full workflow verified without real Jira
  ```

  **Commit**: YES
  - Message: `test(integration): add integration tests and polish`
  - Files: `tests/integration/*.ts`, `deno.json`

---

## Commit Strategy

| After Task | Message | Files | Verification |
|------------|---------|-------|--------------|
| 1 | `feat(init): setup deno project with types and structure` | deno.json, main.ts, src/ | deno check |
| 2 | `feat(config): add config file finder and loader` | src/core/config.ts, tests/ | deno test |
| 3 | `feat(markdown): add frontmatter parser and serializer` | src/core/markdown.ts, tests/ | deno test |
| 4 | `feat(acli): add ACLI subprocess wrapper` | src/core/acli.ts, tests/ | deno test |
| 5 | `feat(adf): add markdown to ADF bidirectional conversion` | src/core/adf.ts, tests/ | deno test |
| 6 | `feat(links): add issue link type mapping and diff` | src/core/links.ts, tests/ | deno test |
| 7 | `feat(diff): add field-level issue diff` | src/core/diff.ts, tests/ | deno test |
| 8 | `feat(cli): setup Cliffy command structure` | src/cli/, main.ts | deno task jac --help |
| 9 | `feat(create): implement jac create command` | src/cli/commands/create.ts | deno task jac create |
| 10 | `feat(push): implement jac push command` | src/cli/commands/push.ts | deno task jac push |
| 11 | `feat(pull): implement jac pull command` | src/cli/commands/pull.ts | deno task jac pull |
| 12 | `feat(diff): implement jac diff command` | src/cli/commands/diff.ts | deno task jac diff |
| 13 | `test(integration): add integration tests and polish` | tests/integration/ | deno test |

---

## Success Criteria

### Verification Commands (Automated - MockAcliRunner)
```bash
# All tests pass (using MockAcliRunner, no real ACLI required)
deno test
# Expected: All tests pass

# Type check passes
deno check main.ts
# Expected: No errors

# Lint passes
deno lint
# Expected: No errors

# CLI help works (no ACLI needed)
deno task jac --help
# Expected: Shows all commands

# Integration tests (mocked)
deno task test:integration
# Expected: Full workflow passes with MockAcliRunner
```

### Manual Verification (Real ACLI - Optional)
```bash
# Only run these when ACLI is installed and authenticated
# These are NOT required for automated CI

# Create command works (requires ACLI)
deno task jac create test.md
# Expected: Creates issue, updates frontmatter

# Push command works (requires ACLI)
deno task jac push test.md --yes
# Expected: Updates Jira issue

# Pull command works (requires ACLI)
deno task jac pull test.md --yes
# Expected: Updates local file

# Diff command works (requires ACLI)
deno task jac diff test.md
# Expected: Shows differences or "No differences"
```

### Final Checklist
- [ ] All "Must Have" present
- [ ] All "Must NOT Have" absent
- [ ] All unit tests pass (using MockAcliRunner)
- [ ] Type check passes
- [ ] Lint passes
- [ ] AcliRunner DI pattern implemented (enables testing without real ACLI)
- [ ] Commands work with ACLI (manual verification when ACLI available)
