# Draft: JAC Bundle & Install

## Requirements (confirmed)
- Bundle as single executable targeting macOS **Apple Silicon only (aarch64)**
- Add `jac install` command with shell integration (bash, fish, zsh)
- Add `jac uninstall` command for clean removal
- Add `./jac` shell script at project root for development try-runs

## Technical Decisions
- **Architecture**: Apple Silicon only (aarch64-apple-darwin)
- **Dev script**: `./jac` at project root
- **Uninstall**: Yes, include `jac uninstall` command
- (pending) Installation path - see options below

## Research Findings

### Deno Compile
- Command: `deno compile --target aarch64-apple-darwin --output jac main.ts`
- Permissions baked in at compile time (need `-A` or specific permissions)
- Binary size ~90-100MB (includes Deno runtime)
- Cross-compilation supported
- Use `--include` for bundling additional files if needed

### Shell PATH Integration (from rustup/nvm patterns)
- **Best practice**: Create env script with idempotent PATH check, source from RC files
- **Marker comments**: `# >>> jac initialize >>>` ... `# <<< jac initialize <<<`
- **RC files**:
  - Bash: ~/.bashrc, ~/.bash_profile
  - Zsh: ~/.zshrc or $ZDOTDIR/.zshenv  
  - Fish: ~/.config/fish/conf.d/jac.fish (dedicated file, not config.fish)
- **Idempotent pattern**:
  ```bash
  case ":${PATH}:" in
      *:"$JAC_BIN":*) ;;
      *) export PATH="$JAC_BIN:$PATH" ;;
  esac
  ```

### Installation Path Options
| Path | Pros | Cons |
|------|------|------|
| `/usr/local/bin` | Already in PATH, traditional Unix | May need sudo, mixed with Homebrew on Intel |
| `~/.local/bin` | No root needed, XDG standard, modern | Not in default PATH, needs shell config |
| `/opt/jac` | Self-contained | Requires root, not in PATH |

**Recommendation**: `~/.local/bin` (user-space, no sudo, modern standard)

## Open Questions
1. **Installation path**: User originally said /opt/jac but research suggests ~/.local/bin is better. Which to use?

## Scope Boundaries
- INCLUDE: macOS ARM bundling, install command, uninstall command, shell PATH integration (bash/zsh/fish), dev shell script
- EXCLUDE: Intel Mac support, Windows/Linux targets, Homebrew formula
