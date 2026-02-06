# Issues & Gotchas

This file tracks problems encountered and their solutions.

---

## [2026-02-06] Cliffy Import Path Correction
**Problem**: Initial Task 1 implementation used incorrect Cliffy import
- Original: `"cliffy": "https://deno.land/x/cliffy@v1.0.0-rc.8/mod.ts"` (deno.land/x)
- Attempted: `"cliffy/": "https://deno.land/x/cliffy@v1.0.0-rc.8/"` (path mapping)
- Correct: `"@cliffy/command": "jsr:@cliffy/command@^1.0.0-rc.8"` (JSR package)

**Root Cause**: Cliffy v1.0.0-rc.8 is published on JSR, not deno.land/x
**Solution**: Use JSR import: `import { Command } from "@cliffy/command"`
**Impact**: Task 1 verification initially failed, required correction before proceeding

