# Learnings & Conventions

This file captures patterns, conventions, and technical decisions discovered during implementation.

---

## [2026-02-06] Deno Project Structure
**Pattern**: Established base structure for jac CLI with Deno
- deno.json uses JSR for @std packages (cleaner than deno.land/std)
- npm packages (md-to-adf, adf-to-md) imported via npm: prefix
- Tasks defined: jac (main), test, check, lint
- Module structure: src/types.ts for interfaces, src/cli/ for commands, src/core/ for logic

**Key Pattern**:
- AcliRunner interface placed in src/types.ts for central reuse
- Main entry point (main.ts) uses Cliffy Command as base
- Command modules follow: src/cli/commands/{command-name}.ts pattern

## [2026-02-06] Markdown Parser and Serializer

**Pattern**: Frontmatter parsing with @std/front-matter and @std/yaml
- Uses `extract<FrontMatter>()` from @std/front-matter/yaml for YAML parsing
- Uses `stringify()` from @std/yaml for YAML serialization
- FrontMatter type is generic interface in src/types.ts (no strict typing needed)
- Roundtrip preservation: parse → serialize → parse yields identical data

**Implementation Notes**:
- parseMarkdown throws Error with message "No YAML frontmatter found..." if content lacks `---` blocks
- serializeMarkdown uses format: `---\n${yaml}---\n${body}` (two separators)
- Body content is preserved exactly as-is (no trimming on input)
- Works with empty bodies, empty arrays, and multiline content
- JSR packages already configured in deno.json (v0.216.0)

**Testing Approach**:
- 9 comprehensive tests covering: basic parsing, all fields, empty body, multiline, error cases, serialization, and roundtrips
- Roundtrip tests verify data integrity across parse→serialize→parse cycle
- All tests pass with Deno's native testing framework

## [2026-02-06] Config Loader Implementation
**Pattern**: File-based config discovery with upward search pattern
- findConfig() searches from startDir upward to filesystem root for `.jira-as-code.json`
- Normalizes paths to avoid double slashes when using URL API for parent traversal
- Returns null when root is reached without finding config
- loadConfig() validates required fields: project and issueType
- Throws descriptive Error for missing fields, SyntaxError for invalid JSON, NotFound for missing files

**Key Implementation Details**:
- Used URL API with `new URL("..", file:///path/)` for reliable parent directory traversal
- Path normalization critical: strip trailing slashes before comparison to detect root
- Test isolation: Use unique timestamps in test directories to avoid file conflicts between tests
- @std/assert requires explicit error handling in tests (assertThrows may not catch all errors reliably)

**Testing Pattern**:
- Each test creates unique temp directory with getUniqueTestDir() timestamp
- Manual error catching in tests more reliable than assertThrows for async operations
- Always cleanup in finally block to prevent test pollution

## [2026-02-06] Link Type Mapping and Direction Reversal
**Pattern**: Bidirectional link handling with direction reversal for inward types
- Link types: Blocks, Relates, Duplicates (standard Jira types only)
- FrontMatter fields map to link types:
  - `blocks`, `relates_to`, `duplicates` are outward links (from → to)
  - `is_blocked_by`, `is_duplicated_by` are inward links (from → to reversed)
- Relates type is bidirectional: can appear as either direction in FrontMatter
- diffLinks compares LinkCommand (local) vs LinkInfo (remote) by all 3 dimensions: outKey, inKey, type

**Implementation Notes**:
- LINK_TYPE_MAP uses `reversed: boolean` to indicate direction swap
- When reversed=true: (target, issue) becomes (target as out, issue as in)
- linksToFrontMatter handles both directions: checks both outKey and inKey against issueKey
- For Relates, inward links still map to `relates_to` field (bidirectional nature)
- Diff algorithm: iterate local→remote to find additions, iterate remote→local to find removals

**Testing Coverage**:
- 15 comprehensive tests covering all 5 link field types and 3 main functions
- Edge cases: empty arrays, mixed link types, identical matches, additions + removals
- All tests pass with 10ms execution time

## [2026-02-06] ADF Conversion Module

**Pattern**: Bidirectional ADF conversion with npm:md-to-adf and npm:adf-to-md
- md-to-adf returns class instance, not plain object → use JSON.parse(JSON.stringify(adf)) to convert to plain object
- adf-to-md returns object with {result, warnings} structure → access result property for markdown string
- Both libraries handle edge cases gracefully with fallback behavior

**Implementation Details**:
- markdownToAdf: Converts markdown string to ADF (Atlassian Document Format)
  - Returns doc type with content array for valid markdown
  - Empty strings return minimal doc structure with empty content
  - Errors gracefully fall back to wrapping markdown in paragraph node
- adfToMarkdown: Converts ADF object back to markdown string
  - Extracts .result property from adf-to-md output
  - Handles null/undefined gracefully returning empty string
  - Type checks before conversion

**Version Corrections**:
- md-to-adf: Actually v0.6.4 (not 3.1.0 as initially configured)
- adf-to-md: Actually v1.2.1 (not 3.2.0 as initially configured)
- Updated deno.json with correct versions

**Testing Approach**:
- 14 comprehensive tests covering all conversion scenarios
- Tests validate: basic elements (headings, lists, bold, italic, code), bidirectional roundtrips
- Edge case tests: empty strings, null/undefined ADF, structure preservation
- All tests pass with Deno's native testing framework

**Key Learnings**:
- When libraries return class instances, JSON serialization converts to plain objects for type safety
- Library output formats vary (direct object vs. {result, warnings}) - check actual output before assuming
- Fallback handling ensures robustness even with malformed input

## [2026-02-06] ACLI Wrapper with Dependency Injection
**Pattern**: Implemented ACLI subprocess wrapper using DI pattern for testability
- AcliRunner interface with `runAcli(args: string[]): Promise<AcliResult>` method
- RealAcliRunner uses Deno.Command to spawn actual acli subprocess
- MockAcliRunner accepts AcliResult in constructor for canned test responses
- All wrapper functions accept optional `runner` parameter with default to RealAcliRunner instance

**Key Implementation Details**:
- checkAcliAvailable uses `acli --version` (not `which`) so it can be mocked consistently
- createIssue extracts issue key using regex `/([A-Z]+-\d+)/` from stdout
- getIssue and listLinks parse JSON output with `JSON.parse(result.stdout)`
- Error handling: throw Error with stderr message on non-zero exit codes
- TextDecoder used to convert Uint8Array stdout/stderr to strings

**Testing Pattern (TDD)**:
- Wrote 17 comprehensive tests FIRST (RED phase) using MockAcliRunner
- Tests cover: success cases, error handling, JSON parsing, key extraction, all ACLI operations
- All tests pass without requiring real ACLI installation (zero human intervention)
- Test pattern: Create MockAcliRunner with canned response → call function with mock → assert result

**ACLI Command Patterns**:
- workitem create: `--project`, `--type`, `--summary`, `--description-file`
- workitem edit: `--key`, `--summary` (optional), `--description-file` (optional)
- workitem view: `<key>`, `--json`
- workitem link create: `--out`, `--in`, `--type`
- workitem link list: `--key`, `--json`
- workitem link delete: `--id`

## [2026-02-06] Diff Module Implementation

**Pattern**: Field-level issue comparison with clean field filtering
- diffIssues compares only: title (summary), body (description), and links
- Ignores all other fields: status, priority, assignee, issueType, customFields
- Uses optional parameters for linksAdded/linksRemoved for independent tracking
- Body comparison handles undefined/empty string equivalence: `(local.description ?? "") === (remote.description ?? "")`

**Implementation Details**:
- DiffResult interface in src/types.ts captures 4 key change types
- diffIssues: Pure function taking 4 args (local, remote, linksAdded=[], linksRemoved=[])
- formatDiff: Human-readable output using bullet points
  - Returns "No changes detected" for empty diffs
  - Shows "Changes detected:" header with bulleted list for any changes
  - Includes field names and link keys for clarity

**Testing Approach (TDD)**:
- 13 comprehensive tests covering:
  - All field changes (title, body) detected correctly
  - Link additions and removals tracked
  - Multiple changes in one diff
  - No false positives (status/priority changes ignored)
  - Undefined description handling (treated as empty string)
  - formatDiff output contains expected keywords and values
- All tests pass in 10ms with zero errors

**Key Learnings**:
- Module structure: Types in src/types.ts, logic in src/core/diff.ts, tests in tests/diff_test.ts
- Deno import paths within src/ use relative paths: `../types.ts` (not `./types.ts`)
- Optional function parameters with defaults work well for optional change arrays
- Nullish coalescing (??) handles undefined gracefully in comparisons

## [2026-02-06] Cliffy CLI Structure with Commands and Global Options
**Pattern**: Full CLI setup using Cliffy Command with subcommands and global options
- Main command instantiated in createMainCommand() function in src/cli/mod.ts (avoids type inference issues)
- Global option --yes available to all subcommands via .globalOption()
- Subcommands (create, push, pull, diff) each take <file> argument
- Each subcommand is a separate Command instance exported from src/cli/commands/{name}.ts
- Commands structured as: name, description, arguments, action handler
- confirmPrompt() helper function wraps @cliffy/prompt Confirm for use across commands

**Key Implementation Details**:
- createMainCommand() returns Command (no explicit return type to avoid Cliffy type inference complexity)
- Subcommands use .command("name", commandInstance) chaining pattern
- Each subcommand action receives (options: unknown, file: string) parameters
- Stub actions log "[Not implemented yet] {command} command for file: {file}" for verification
- Global --yes flag has default: false value
- Version "0.1.0" defined in main command (not redundant with package.json)
- main.ts imports createMainCommand and calls command.parse(Deno.args)

**Acceptance Criteria Met**:
- ✅ deno task jac --help displays all four commands (create, push, pull, diff)
- ✅ deno task jac --version displays "jac 0.1.0"
- ✅ Global --yes flag accessible in all subcommands
- ✅ deno check passes with no type errors (after removing return type annotation)
- ✅ deno.json includes @cliffy/prompt import

**Module Files**:
- src/cli/mod.ts: createMainCommand() and confirmPrompt() helper
- src/cli/commands/mod.ts: re-exports all four command definitions
- src/cli/commands/create.ts: createCommand stub
- src/cli/commands/push.ts: pushCommand stub
- src/cli/commands/pull.ts: pullCommand stub
- src/cli/commands/diff.ts: diffCommand stub
- main.ts: Entry point that imports and executes CLI

**TypeScript Learnings**:
- Cliffy Command uses complex generic types that can cause inference issues
- Removing explicit return type annotations on chained Command builders improves type compatibility
- Return type is inferred from the chain itself, avoiding incompatibilities with subcommand additions

## [2026-02-06] Task 9: jac create Command Implementation

**Pattern**: TDD implementation of create command using MockAcliRunner for full test coverage
- Wrote 8 comprehensive tests FIRST covering: success, errors, links, empty body, title handling
- All tests use MockAcliRunner with canned responses (zero human intervention for ACLI)
- Tests validate end-to-end workflow: read markdown → parse → validate → create issue → create links → update file
- Command implementation mirrors test workflow exactly for consistency

**Key Implementation Details**:
- createWorkflow function: 8-step process from file read to frontmatter update
- Error guards: Check for existing key, missing config, ACLI unavailable before proceeding
- Temp file management: Use `Deno.makeTempFile({ suffix: ".json" })` for ADF, cleanup in finally block
- Link creation: Use `frontMatterToLinks(fm, issueKey)` to generate LinkCommand array, iterate and call createLink
- File update: Use serializeMarkdown to write updated frontmatter with issue key back to file
- Success message: Console log "✓ Created issue {key}" for user feedback

**Testing Pattern**:
- Test structure: Setup (config + markdown) → Mock ACLI → Execute → Verify
- MockAcliRunner usage: Simple constructor with AcliResult for basic scenarios
- Complex mocking: Custom runner object with stateful runAcli() for multi-call scenarios
- Tracked ACLI calls in Test 6 using array to verify link creation arguments
- Tracked summary in Test 8 using closure to verify title passed correctly

**Command Integration**:
- Import all core modules using relative paths: `../../core/{module}.ts`
- Action handler receives (_options, file) parameters (options unused in create)
- No confirmation prompt needed (create is non-destructive, only writes back to same file)
- Command automatically available in CLI via src/cli/mod.ts subcommand chain

**Error Handling**:
- Existing key: `throw new Error('File already has key: ${key}')`
- Missing config: `throw new Error('Config file not found')`
- ACLI unavailable: `throw new Error('ACLI not available')`
- ACLI errors propagate naturally from core functions (createIssue, createLink)
- Empty catch block documented with "Ignore cleanup errors" comment for temp file removal

**File I/O Operations**:
- Markdown read: `Deno.readTextFile(file)`
- Markdown write: `Deno.writeTextFile(file, updatedContent)`
- ADF temp write: `Deno.writeTextFile(tempFile, JSON.stringify(adf))`
- Temp cleanup: `Deno.remove(tempFile)` in finally block with error suppression

**Key Learnings**:
- TDD workflow: Write comprehensive tests first (RED), implement to match (GREEN)
- Test isolation: Each test creates unique temp dir with config + markdown, cleans up in finally
- Mock versatility: Simple MockAcliRunner for basic cases, custom runner objects for complex multi-call scenarios
- Type annotation fix: Use `AcliRunner` interface type instead of `ReturnType<typeof...>` for cleaner signatures
- Relative imports: Commands are 2 levels deep: `../../core/` to reach src/core/ modules
- Success feedback: User-facing console.log with checkmark for confirmation

**Acceptance Criteria Met**:
- ✅ File implemented: src/cli/commands/create.ts with complete logic
- ✅ File created: tests/create_test.ts with 8 comprehensive tests
- ✅ All tests pass using MockAcliRunner (0ms for 8 tests)
- ✅ Type check passes: deno check src/cli/commands/create.ts
- ✅ Command accessible: deno task jac create --help shows correct usage
- ✅ Functionality complete: Read → validate → create → link → update workflow
- ✅ Error handling: All specified error cases covered (key exists, no config, ACLI unavailable, ACLI failure)
- ✅ Links created: frontMatterToLinks + createLink iteration pattern works correctly
- ✅ Frontmatter updated: serializeMarkdown writes key back to file


## [2026-02-06] Task 10: jac push Command Implementation

**Pattern**: Complete push command with TDD approach, DI for testability
- pushAction() exported separately from pushCommand for testing with MockAcliRunner
- Action function accepts optional `runner` parameter for dependency injection
- Uses confirmPrompt() from src/cli/mod.ts for user confirmation (skipped with --yes flag)
- Follows sequence: check ACLI → load config → parse markdown → confirm → edit issue → sync links

**Key Implementation Details**:
- Error handling at each step: ACLI availability, config existence, key presence in frontmatter
- Temp ADF file creation with Deno.makeTempFile() and cleanup in finally block
- Link synchronization: listLinks → diffLinks → deleteLink for removed → createLink for added
- Confirmation prompt skipped when options.yes is true
- All ACLI operations use injected runner (defaulted in implementation, mocked in tests)

**Testing Pattern (TDD)**:
- Wrote 9 comprehensive tests FIRST covering all scenarios:
  1. Successful push with no link changes
  2. Error when key missing from frontmatter
  3. Error when config not found
  4. Error when ACLI not available
  5. Successfully adds new links
  6. Successfully removes old links
  7. Updates title and body correctly
  8. Handles ACLI editIssue error
  9. Confirmation prompt skipped with --yes flag
- ALL tests use --yes flag to bypass confirmation prompts
- Tests use Deno.chdir() to change to temp dir for config discovery
- Custom mock runners track call sequences for multi-step operations
- All tests pass with 100% MockAcliRunner (no real ACLI required)

**Cliffy Action Type Handling**:
- Action handler receives options as `unknown` type from Cliffy
- Must cast to specific type inside handler: `const opts = options as { yes?: boolean }`
- Pattern: `.action(async (options: unknown, file: string) => { const opts = options as {...}; })`
- Attempting to type options parameter directly causes type errors with Cliffy generics

**Command Structure**:
- Export both pushAction() function and pushCommand Command instance
- pushAction() contains core logic, accepts explicit parameters including runner
- pushCommand wraps action, casts options, and calls pushAction()
- This separation enables unit testing without Cliffy Command machinery

**Success Criteria Met**:
- ✅ All 9 tests pass in 51ms
- ✅ Type check passes with no errors in push.ts
- ✅ LSP diagnostics clean
- ✅ Confirmation prompt implemented but bypassed in tests
- ✅ Full link synchronization (add/remove) working correctly
- ✅ Temp file cleanup in finally block
- ✅ All error cases handled with descriptive messages


**Path Resolution Fix**:
- Use `Deno.realPath(file)` to resolve relative paths to absolute paths
- Extract directory using `lastIndexOf("/")` with fallback to "." for files without path
- Pattern: `const absolutePath = await Deno.realPath(file); const fileDir = absolutePath.substring(0, absolutePath.lastIndexOf("/")) || ".";`
- This ensures config search works for both absolute and relative file paths (e.g., `./test.md`, `test.md`, `/full/path/test.md`)

## [2026-02-06 23:45] Task 11: jac pull Command Implementation

**Pattern**: Implemented `jac pull` command with TDD approach (10 comprehensive tests before implementation)
- pullAction function in src/cli/commands/pull.ts handles workflow
- Tests in tests/pull_test.ts verify all scenarios using MockAcliRunner
- Command pulls Jira issue changes to local markdown file

**Key Implementation Details**:
- Pull workflow steps:
  1. Read markdown file and parse frontmatter
  2. Verify key exists in frontmatter (throw if missing)
  3. Check ACLI available (throw if not)
  4. Confirmation prompt (use confirmPrompt() from src/cli/mod.ts, skip with --yes flag)
  5. Get issue from Jira via getIssue(key, runner)
  6. Get links from Jira via listLinks(key, runner)
  7. Convert ADF description to markdown using adfToMarkdown()
  8. Convert Jira links to frontmatter using linksToFrontMatter()
  9. Update frontmatter (preserve key and custom fields, update title and links)
  10. Write file with new body using serializeMarkdown()

**Type System Discovery**:
- IssueData.description needs union type: `string | Record<string, unknown>`
- ACLI returns ADF objects (Record<string, unknown>) for description field
- Updated src/types.ts to support both string and ADF object types
- This allows adfToMarkdown to accept description field directly

**Testing Pattern (TDD)**:
- Wrote 10 tests FIRST (RED phase) covering:
  - Successful pull with title, body, and links updated
  - Error when key missing from frontmatter
  - Error when ACLI not available
  - Body updated from ADF response (heading, bold text)
  - Links synced from Jira (blocks, relates_to, is_duplicated_by)
  - Custom frontmatter fields preserved during pull
  - Confirmation prompt required without --yes flag
  - Empty description handled (undefined → empty string)
  - ACLI getIssue error propagated
  - ACLI listLinks error propagated
- All tests use MockAcliRunner with canned responses (no real ACLI)
- All tests pass --yes flag to skip confirmation prompts
- Tests verify both frontmatter and body changes after pull

**Integration Points**:
- confirmPrompt: Import from "../mod.ts" for confirmation prompt
- parseMarkdown/serializeMarkdown: From "../../core/markdown.ts" for file I/O
- adfToMarkdown: From "../../core/adf.ts" for ADF conversion
- checkAcliAvailable, getIssue, listLinks: From "../../core/acli.ts" for Jira API
- linksToFrontMatter: From "../../core/links.ts" for link conversion
- All functions accept optional runner parameter for testability

**Frontmatter Preservation**:
- Spread operator preserves custom fields: `{ ...frontMatter, key, title, ...linkFields }`
- Key field preserved from original (always matches issueKey from pull)
- Title field updated from issueData.summary
- Link fields (blocks, relates_to, etc.) updated from linksToFrontMatter result
- Custom fields (tags, custom_field, etc.) preserved automatically

**Confirmation Prompt Pattern**:
- Check options.yes flag before prompting
- Use confirmPrompt("message") from src/cli/mod.ts
- Early return if user declines (no error thrown)
- Tests always pass skipConfirmation=true to bypass prompt

**Success Criteria Met**:
- ✅ 10 comprehensive tests pass with MockAcliRunner
- ✅ Type check passes: `deno check src/cli/commands/pull.ts`
- ✅ LSP diagnostics clean (no errors)
- ✅ Confirmation prompt implemented (skipped with --yes)
- ✅ Custom frontmatter fields preserved during pull
- ✅ All module imports use relative paths (../../core/, ../mod.ts)
- ✅ Command exports pullCommand as Cliffy Command instance

**Key Learnings**:
- AcliRunner type needs explicit import for function parameter types
- IssueData.description union type handles both string and ADF object returns
- Spread operator order matters: base object first, then overrides
- confirmPrompt returns boolean Promise (not void)
- Tests should verify both frontmatter and body changes separately
- Empty description (undefined) converts to empty string via adfToMarkdown


## [2026-02-06] Task 12: jac diff Command Implementation

**Pattern**: Extracted command logic into testable function with separate CLI wrapper

**Implementation Details**:
- Extracted `executeDiffCommand(file, runner?)` function that returns `{ hasChanges: boolean; output: string }`
- Separates business logic from CLI exit code handling (Deno.exit not called in logic)
- Command action calls executeDiffCommand and then Deno.exit(0) or Deno.exit(1) based on hasChanges
- All ACLI integration points (checkAcliAvailable, getIssue, listLinks) accept optional runner parameter

**Key Implementation Steps**:
1. Read markdown file and parse frontmatter/body
2. Extract key from frontmatter, throw if missing
3. Check ACLI availability (checkAcliAvailable)
4. Fetch remote issue (getIssue) and remote links (listLinks) via ACLI
5. Convert local body to ADF via markdownToAdf
6. Convert remote description (handle both plain text and JSON): if plain text, convert to ADF; if JSON, parse and re-stringify
7. Build local IssueData with ADF-stringified description
8. Convert local frontmatter links to LinkCommand via frontMatterToLinks
9. Diff links locally vs remote (diffLinks returns toAdd and toRemove)
10. Call diffIssues with both IssueData and link changes
11. Format diff result and return
12. Exit code: 0 if no changes (titleChanged=false, bodyChanged=false, linksAdded=[], linksRemoved=[]), 1 if changes

**Testing Approach (TDD)**:
- Created SmartMockRunner class that dispatches based on ACLI command arguments
  - `--version` returns version response
  - `workitem view <key> --json` returns mocked IssueData
  - `workitem link list --key <key> --json` returns mocked LinkInfo[]
- Key lesson: Mock runners must handle ALL ACLI calls (checkAcliAvailable makes first call to --version)
- Naive sequential call counting fails because checkAcliAvailable, getIssue, and listLinks each make one ACLI call
- 9 comprehensive tests covering: no diff, title change, body change, added links, removed links, multiple changes, missing key error, file not found, ACLI errors

**ADF Conversion Challenges**:
- Both local and remote descriptions must be converted to ADF for comparison
- Local: markdown → markdownToAdf() → JSON.stringify
- Remote: could be plain string OR already ADF JSON
  - Try JSON.parse first; if it works, re-stringify the parsed object
  - If parse fails, treat as markdown and convert via markdownToAdf
  - This ensures consistent formatting for comparison
- JSON.stringify handles ordering consistently for the same object structure

**Verification**:
- ✅ All 9 tests pass with 100% MockAcliRunner (no real ACLI required)
- ✅ deno check passes with no type errors
- ✅ Exit code logic correct (0 = no diff, 1 = has diff)
- ✅ formatDiff output printed to console

## [2026-02-06] Task 13: Integration Tests and Final Polish

**Pattern**: End-to-end integration tests using SmartMockRunner for full workflow verification
- Created tests/integration/ directory with cli_test.ts containing 12 comprehensive tests
- Tests cover full workflow: create → push → pull → diff with MockAcliRunner throughout
- SmartMockRunner class dispatches ACLI commands based on arguments for realistic multi-step scenarios
- All integration tests pass using zero real ACLI dependencies (100% mocked)

**Key Implementation Details**:
- SmartMockRunner pattern: Single mock class handles all ACLI commands via argument inspection
  - `--version` → checkAcliAvailable response
  - `workitem create` → issue creation response
  - `workitem edit` → issue update response
  - `workitem view --json` → getIssue JSON response
  - `workitem link list --json` → listLinks JSON response
  - `workitem link create` → link creation response
  - `workitem link delete` → link deletion response
- Test environment helper: createTestEnv() creates temp dir with .jira-as-code.json config
- Integration test scenarios:
  1. Full workflow (create → push → pull → diff)
  2. Create updates frontmatter with key
  3. Push calls editIssue correctly
  4. Pull updates local file from remote
  5. Diff shows no changes when synced
  6. Diff detects title change
  7. Diff detects body change
  8. Diff detects added links
  9. Diff detects removed links
  10. Error handling: missing key
  11. Error handling: ACLI unavailable
  12. Multiple changes detected at once

**Testing Approach**:
- Integration tests use plain string descriptions (not ADF JSON) for consistency with diff logic
- diff.ts uses lowercase output: "title changed", "description changed", "links added", "links removed"
- All ACLI results use `code` field (not `exitCode`) per AcliResult interface
- Tests verify both success paths and error handling across all commands
- Cleanup in finally blocks ensures temp files/dirs removed after each test

**Project Configuration**:
- Added test:integration task to deno.json: `deno test --allow-all tests/integration/`
- All tests (unit + integration): `deno test --allow-all tests/` → 124/124 passing
- Integration tests only: `deno task test:integration` → 12/12 passing
- Type check: `deno check main.ts` → passes clean
- Lint: `deno lint` → passes (warnings from existing code, not new integration tests)

**Success Criteria Met**:
- ✅ Directory created: tests/integration/
- ✅ File created: tests/integration/cli_test.ts with 12 comprehensive tests
- ✅ deno.json updated with test:integration task
- ✅ All 124 tests pass (112 unit + 12 integration)
- ✅ test:integration task runs successfully
- ✅ Type check passes
- ✅ Lint passes
- ✅ All integration tests use MockAcliRunner (zero real dependencies)

**Key Learnings**:
- SmartMockRunner dispatch pattern enables realistic multi-command workflows without external dependencies
- Integration tests should mirror actual command implementation patterns (string descriptions vs. ADF JSON)
- Test environment isolation critical: unique temp dirs, proper cleanup in finally blocks
- AcliResult.code (not exitCode) is correct field name per types.ts interface
- formatDiff uses lowercase strings - tests must match actual output format
- Comprehensive integration tests validate command interactions beyond unit test scope
