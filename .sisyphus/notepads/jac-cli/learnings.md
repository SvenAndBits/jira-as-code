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
