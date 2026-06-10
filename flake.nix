{
  description = "jac — manage Jira issues as markdown files (Jira as Code)";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
          config.allowUnfree = true; # acli is unfree
        };
        inherit (pkgs) lib;

        version = (lib.importJSON ./deno.json).version;

        # Stage 1 — fetch all Deno deps (JSR + npm) into DENO_DIR.
        # Network is only permitted in a fixed-output derivation, so the
        # populated cache is pinned by outputHash. Regenerate outputHash
        # whenever deno.lock changes — see CONTRIBUTING.md "Updating the
        # Nix flake".
        denoDeps = pkgs.stdenvNoCC.mkDerivation {
          pname = "jac-deno-deps";
          inherit version;
          src = ./.;
          nativeBuildInputs = [ pkgs.deno ];
          dontInstall = true;
          buildPhase = ''
            export DENO_DIR="$out"
            deno cache --lock=deno.lock main.ts

            # Keep only the fetched module sources (remote/ = JSR+https,
            # npm/ = npm packages). Everything else deno writes into DENO_DIR
            # is a rebuildable cache that breaks reproducibility: the SQLite
            # analysis/code DBs (+ their -wal/-shm sidecars) embed timestamps
            # and OS-dependent page layout, and gen/ holds transpiled output.
            # Stage 2's offline `deno compile` regenerates all of them from the
            # sources, so dropping them yields a byte-identical FOD everywhere.
            find "$out" -mindepth 1 -maxdepth 1 \
              ! -name remote ! -name npm -exec rm -rf {} +
          '';
          outputHashMode = "recursive";
          outputHashAlgo = "sha256";
          # Reproducible across platforms — only pure-JS sources remain.
          outputHash = "sha256-bLExWI6weZfXcx6zT4l4vqUixvfXW+aXY3ISK0M3RV4=";
        };

        # Stage 2 — compile the standalone binary offline from the cached deps.
        jac = pkgs.stdenvNoCC.mkDerivation {
          pname = "jac";
          inherit version;
          src = ./.;
          nativeBuildInputs = [ pkgs.deno ];
          buildPhase = ''
            export DENO_DIR="$(mktemp -d)"
            cp -r ${denoDeps}/. "$DENO_DIR/"
            chmod -R u+w "$DENO_DIR"
            export DENO_NO_UPDATE_CHECK=1
            deno compile -A --cached-only --output jac-bin main.ts
          '';
          installPhase = ''
            mkdir -p "$out/bin"
            cp jac-bin "$out/bin/jac"
          '';
        };
      in
      {
        packages = {
          inherit jac;
          default = jac;
        };

        devShells.default = pkgs.mkShell {
          packages = [
            jac
            pkgs.acli
            pkgs.difftastic
          ];
        };
      }
    );
}
