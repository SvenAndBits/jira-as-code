#!/bin/bash
# Development shell script for JAC CLI

# Get the directory where this script is located
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Run deno with all arguments (using absolute path to main.ts)
exec deno run -A "$SCRIPT_DIR/main.ts" "$@"
