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

// Deno.execPath() is the jac binary when compiled, but the deno
// executable under `deno run` — in that case compile on the fly so we
// never install deno itself as "jac".
async function resolveSourceBinary(): Promise<string> {
  const execPath = Deno.execPath();
  const execName = execPath.split("/").pop() ?? "";

  if (execName !== "deno") {
    return execPath;
  }

  const mainModule = new URL(Deno.mainModule);
  if (mainModule.protocol !== "file:") {
    throw new Error(
      "Cannot determine source location for compilation. " +
        "Run 'deno task bundle' and install from the compiled binary.",
    );
  }

  console.log("Running from source — compiling jac binary...");
  const tempDir = await Deno.makeTempDir({ prefix: "jac-install-" });
  const outPath = `${tempDir}/jac`;

  const command = new Deno.Command(execPath, {
    args: ["compile", "-A", "--output", outPath, mainModule.pathname],
    stdout: "inherit",
    stderr: "inherit",
  });
  const { code } = await command.output();
  if (code !== 0) {
    throw new Error(`deno compile failed with exit code ${code}`);
  }

  return outPath;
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

    const sourceBinary = await resolveSourceBinary();
    const binDir = `${home}/.local/bin`;
    const shareDir = `${home}/.local/share/jac`;

    await Deno.mkdir(binDir, { recursive: true });
    await Deno.mkdir(shareDir, { recursive: true });

    const targetPath = `${binDir}/jac`;
    await Deno.copyFile(sourceBinary, targetPath);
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
