import { Command } from "@cliffy/command";
import { Confirm } from "@cliffy/prompt";
import {
  syncCommand,
  diffCommand,
  convertCommand,
  installCommand,
  uninstallCommand,
} from "./commands/mod.ts";

export async function confirmPrompt(message: string): Promise<boolean> {
  return await Confirm.prompt(message);
}

export function createMainCommand() {
  return new Command()
    .name("jac")
    .version("0.1.0")
    .description("Jira-as-Code CLI tool")
    .globalOption("--yes", "Skip all confirmation prompts", { default: false })
    .command("sync", syncCommand)
    .command("diff", diffCommand)
    .command("convert", convertCommand)
    .command("install", installCommand)
    .command("uninstall", uninstallCommand);
}



