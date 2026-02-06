#!/usr/bin/env -S deno run -A

import { Command } from "@cliffy/command";

const command = new Command()
  .name("jac")
  .version("0.1.0")
  .description("Jira-as-Code CLI tool");

if (import.meta.main) {
  await command.parse(Deno.args);
}
