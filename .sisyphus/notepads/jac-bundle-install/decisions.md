# Decisions - jac-bundle-install

## [2026-02-09T09:01:13.279Z] Session Start

Session: ses_3be75fb37ffe7fM2Xju0sURfsx

---


## Wave 1: Development Shell Script Created

### Decision: Shell Script Architecture
**Status**: COMPLETED

Created `./jac` as bash shell script wrapper that:
1. Uses `#!/bin/bash` shebang (standard, cross-platform compatible)
2. Resolves script directory dynamically using `"$(dirname "${BASH_SOURCE[0]}")"` 
3. Changes to script directory before invoking deno (ensures imports resolve correctly)
4. Passes all arguments through with `"$@"` (preserves argument quoting)
5. Uses `exec` to replace the shell process (no extra process overhead)

### Why this approach:
- Works from any directory (tested from root and subdirectories)
- Simpler than shell script that uses absolute paths
- Maintains exit codes correctly
- Follows Unix convention for CLI wrapper scripts

### Verification Results:
✓ `./jac --version` exits with code 0, shows version
✓ `./jac --help` shows all commands
✓ Works from subdirectories: `cd src && ../jac --version`
✓ File permissions: `-rwxr-xr-x` (executable)


## Bundle Task Decision

Added `bundle` task to deno.json targeting aarch64-apple-darwin (Apple Silicon).

**Command:** `deno compile --target aarch64-apple-darwin -A --output jac-aarch64-apple-darwin main.ts`

**Rationale:**
- Apple Silicon is the primary development target for this environment
- `-A` flag grants all permissions, matching current dev usage pattern
- Output filename includes architecture suffix for clarity when managing multiple binaries
- Standalone executable enables distribution without Deno runtime dependency

**Verification:**
✓ Binary created successfully (17.16MB)
✓ Mach-O 64-bit executable arm64 format confirmed
✓ Binary executable works: `./jac-aarch64-apple-darwin --version` outputs "jac 0.1.0"


## Install Command Architecture Decisions

### Marker-Based Idempotency
**Decision:** Use start/end comment markers to wrap managed shell configuration blocks.

**Markers:**
```
# >>> jac initialize >>>
# !! Contents within this block are managed by 'jac install' !!
# <<< jac initialize <<<
```

**Rationale:**
- Allows safe repeated installation without duplicating entries
- Clear user communication about managed content
- Follows conda/pyenv pattern familiar to developers
- Simple to parse and remove programmatically

**Alternative considered:** File checksums or tracking metadata - rejected as more complex and fragile.

### Shell Coverage Strategy
**Decision:** Support bash, zsh, and fish shells by default.

**Implementation:**
- Bash: Modify both `.bashrc` and `.bash_profile` (login vs non-login shells)
- Zsh: Single `.zshrc` file
- Fish: Create conf.d drop-in file at `~/.config/fish/conf.d/jac.fish`

**Rationale:**
- Covers >95% of Unix/macOS development environments
- Fish uses different syntax, requires separate approach
- Drop-in file pattern preferred for fish (cleaner than modifying config.fish)

### Installation Location
**Decision:** Install to `~/.local/bin` (XDG Base Directory standard)

**Rationale:**
- Standard location for user binaries on Linux/macOS
- Doesn't require sudo/root permissions
- Separate from system package manager paths
- Follows systemd/XDG conventions

**Alternative considered:** `/usr/local/bin` - rejected due to permission requirements.

### PATH Management Approach
**Decision:** Create sourced env script for POSIX shells, native config for fish.

**POSIX approach:** Shell script at `~/.local/share/jac/env` with case statement
**Fish approach:** Direct PATH manipulation in conf.d file

**Rationale:**
- POSIX script allows single source of truth for bash/zsh
- Fish syntax incompatible with POSIX sh, requires separate file
- Case statement prevents duplicate PATH entries even without markers
- More robust than simple `export PATH="$HOME/.local/bin:$PATH"`

### Test Environment Strategy
**Decision:** Use temporary HOME directory and Deno.env manipulation

**Rationale:**
- Avoids modifying developer's actual shell configuration during tests
- Enables parallel test execution safely
- Tests real filesystem operations (not mocks)
- Verifies actual file creation, permissions, and content

**Implementation detail:** Always restore original HOME in finally block to prevent test pollution.
