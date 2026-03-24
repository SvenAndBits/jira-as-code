import { Command } from "@cliffy/command";

const JAC_MARKER_START = "# >>> jac initialize >>>";
const JAC_MARKER_END = "# <<< jac initialize <<<";

function removeExistingJacBlock(content: string): string {
  const lines = content.split("\n");
  let inBlock = false;
  const filtered = lines.filter((line) => {
    if (line.includes(JAC_MARKER_START)) {
      inBlock = true;
      return false;
    }
    if (line.includes(JAC_MARKER_END)) {
      inBlock = false;
      return false;
    }
    return !inBlock;
  });
  return filtered.join("\n");
}

async function cleanShellRc(rcPath: string): Promise<boolean> {
  try {
    const content = await Deno.readTextFile(rcPath);
    const cleaned = removeExistingJacBlock(content);
    
    if (cleaned !== content) {
      await Deno.writeTextFile(rcPath, cleaned);
      return true;
    }
    return false;
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) {
      return false;
    }
    throw error;
  }
}

async function removePath(path: string, isDirectory = false): Promise<boolean> {
  try {
    if (isDirectory) {
      await Deno.remove(path, { recursive: true });
    } else {
      await Deno.remove(path);
    }
    return true;
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) {
      return false;
    }
    throw error;
  }
}

export const uninstallCommand = new Command()
  .name("uninstall")
  .description("Remove jac from ~/.local/bin and clean shell configs")
  .action(async () => {
    const home = Deno.env.get("HOME");
    if (!home) {
      throw new Error("HOME environment variable not set");
    }

    const removedItems: string[] = [];

    const binPath = `${home}/.local/bin/jac`;
    if (await removePath(binPath)) {
      removedItems.push(`Binary: ${binPath}`);
    }

    const shareDir = `${home}/.local/share/jac`;
    if (await removePath(shareDir, true)) {
      removedItems.push(`Env directory: ${shareDir}`);
    }

    const bashRcPaths = [
      `${home}/.bashrc`,
      `${home}/.bash_profile`,
    ];

    for (const rcPath of bashRcPaths) {
      if (await cleanShellRc(rcPath)) {
        removedItems.push(`Cleaned: ${rcPath}`);
      }
    }

    const zshrcPath = `${home}/.zshrc`;
    if (await cleanShellRc(zshrcPath)) {
      removedItems.push(`Cleaned: ${zshrcPath}`);
    }

    const fishConfPath = `${home}/.config/fish/conf.d/jac.fish`;
    if (await removePath(fishConfPath)) {
      removedItems.push(`Removed: ${fishConfPath}`);
    }

    if (removedItems.length === 0) {
      console.log("✓ jac is not installed (nothing to remove)");
    } else {
      console.log("✓ jac uninstalled successfully!");
      for (const item of removedItems) {
        console.log(`  ${item}`);
      }
      console.log("");
      console.log("Please restart your shell for changes to take effect.");
    }
  });
