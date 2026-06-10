# jac — Jira as Code

Manage Jira issues as markdown files in your repo. Write stories locally, sync them to Jira, and pull remote changes back — with issue links managed via frontmatter.

Built on [Deno](https://deno.land) and the [Atlassian CLI (`acli`)](https://developer.atlassian.com/cloud/acli/).

## Requirements

- `acli` installed and authenticated (`acli auth login`)
- [`difft`](https://difftastic.wilfred.me.uk/) (difftastic) for the `diff` command
- Deno (only when running from source)

## Install

### With Nix / devbox (recommended)

The flake builds `jac` and pulls `acli` and `difftastic` from nixpkgs, so the whole toolchain is reproducible. `acli` is unfree — allow it once (`nix.settings.allowed-unfree` or `NIXPKGS_ALLOW_UNFREE=1`).

```sh
nix run github:SvenAndBits/jira-as-code -- --help   # run directly
nix profile install github:SvenAndBits/jira-as-code  # install jac
nix develop github:SvenAndBits/jira-as-code          # shell with jac + acli + difft
```

In a project that uses jac, add the flake to your `devbox.json` so jac, acli, and difftastic are all on PATH:

```json
{
  "packages": ["github:SvenAndBits/jira-as-code", "acli", "difftastic"]
}
```

Maintainers: see [CONTRIBUTING.md](CONTRIBUTING.md) for the flake dependency-update procedure.

### Without Nix

From a checkout:

```sh
./jac install
```

This compiles a standalone binary, places it at `~/.local/bin/jac`, and adds PATH setup for bash, zsh, and fish. Remove everything with `jac uninstall`. You'll need `acli` and `difft` on PATH separately.

## Setup

Drop a `.jira-as-code.json` into your project (jac searches upward from the story file, like `.gitignore`):

```json
{
    "project": "ABC",
    "issueType": "Story",
    "markdownDir": "stories",
    "prefixes": { "b": "backend", "f": "frontend" },
    "additionalAttributes": { "customfield_10020": 42 }
}
```

| Field | Required | Purpose |
| --- | --- | --- |
| `project` | yes | Jira project key for new issues |
| `issueType` | yes | Issue type for new issues (e.g. `Story`) |
| `markdownDir` | no | Directory with story files, relative to the config |
| `prefixes` | no | Short prefixes for temporary cross-references |
| `additionalAttributes` | no | Extra Jira fields applied on issue creation |

## Story files

A story is a markdown file with YAML frontmatter:

```markdown
---
key: ABC-123
title: Add login button
blocks:
    - ABC-99
relates_to:
    - ABC-100
---

## Description

The body is the Jira description, converted to/from ADF.
```

Link fields: `blocks`, `is_blocked_by`, `relates_to`, `duplicates`, `is_duplicated_by`.

A file without a `key` is a new issue — `jac sync` creates it and writes the assigned key back into the frontmatter.

## Commands

```sh
jac sync <file>          # push local changes to Jira (default)
jac sync --pull <file>   # pull remote state into the local file
jac diff <file>          # show local vs. remote (difftastic)
jac sync --yes <file>    # skip confirmation prompts
jac convert <file>       # markdown <-> ADF, direction auto-detected
```

### Convert

`jac convert` translates between markdown and ADF without touching Jira — useful for debugging conversions or piping into other tools. The direction is detected from the input: an ADF document (`{"type": "doc", ...}`) becomes markdown, anything else is treated as markdown (frontmatter is stripped) and becomes pretty-printed ADF JSON. Use `-` for stdin and `-o -`/no flag for stdout.

```sh
jac convert story.md | jq '.content | length'
jac convert story.md -o story.adf.json
echo "# Hello **world**" | jac convert -
```

### Temporary references

Before a story has a Jira key, other stories can reference it by file prefix. With `"prefixes": { "b": "backend" }`, writing `b-9` in a story body resolves to the Jira key of the file matching `backend-9-*.md` at push time (once that file has been synced).

## Development

```sh
./jac --help        # run from source
deno task check     # type-check
deno task lint
deno task bundle    # compile standalone binary
```
