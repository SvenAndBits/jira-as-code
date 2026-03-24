#!/usr/bin/env -S deno run -A

import { createMainCommand } from "./src/cli/mod.ts";

const command = createMainCommand();

if (import.meta.main) {
  await command.parse(Deno.args);
}
