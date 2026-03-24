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

function addJacBlock(content: string): string {
  const block = `
${JAC_MARKER_START}
# !! Contents within this block are managed by 'jac install' !!
. "$HOME/.local/share/jac/env"
${JAC_MARKER_END}
`;
  return content.trimEnd() + "\n" + block;
}

function getFishInitContent(): string {
  return `${JAC_MARKER_START}
# !! Contents within this block are managed by 'jac install' !!
if not contains "$HOME/.local/bin" $PATH
    set -gx PATH "$HOME/.local/bin" $PATH
end
${JAC_MARKER_END}
`;
}

function getPosixEnvScript(): string {
  return `#!/bin/sh
# jac shell setup
case ":$\{PATH}:" in
    *:"$HOME/.local/bin":*)
        ;;
    *)
        export PATH="$HOME/.local/bin:$PATH"
        ;;
esac
`;
}

async function updateShellRc(rcPath: string): Promise<void> {
  try {
    let content = await Deno.readTextFile(rcPath);
    content = removeExistingJacBlock(content);
    content = addJacBlock(content);
    await Deno.writeTextFile(rcPath, content);
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) {
      return;
    }
    throw error;
  }
}

async function setupFishShell(home: string): Promise<void> {
  const fishConfDir = `${home}/.config/fish/conf.d`;
  const fishConfPath = `${fishConfDir}/jac.fish`;

  await Deno.mkdir(fishConfDir, { recursive: true });
  await Deno.writeTextFile(fishConfPath, getFishInitContent());
}

export const installCommand = new Command()
  .name("install")
  .description("Install jac to ~/.local/bin and configure shell PATH")
  .action(async () => {
    const home = Deno.env.get("HOME");
    if (!home) {
      throw new Error("HOME environment variable not set");
    }

    const execPath = Deno.execPath();
    const binDir = `${home}/.local/bin`;
    const shareDir = `${home}/.local/share/jac`;

    await Deno.mkdir(binDir, { recursive: true });
    await Deno.mkdir(shareDir, { recursive: true });

    const targetPath = `${binDir}/jac`;
    await Deno.copyFile(execPath, targetPath);
    await Deno.chmod(targetPath, 0o755);

    const envScriptPath = `${shareDir}/env`;
    await Deno.writeTextFile(envScriptPath, getPosixEnvScript());

    const bashRcPaths = [
      `${home}/.bashrc`,
      `${home}/.bash_profile`,
    ];

    for (const rcPath of bashRcPaths) {
      await updateShellRc(rcPath);
    }

    await updateShellRc(`${home}/.zshrc`);
    await setupFishShell(home);

    console.log("✓ jac installed successfully!");
    console.log(`  Binary: ${targetPath}`);
    console.log(`  Env script: ${envScriptPath}`);
    console.log("");
    console.log("Please restart your shell or run:");
    console.log('  source "$HOME/.local/share/jac/env"');
  });
