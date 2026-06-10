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

            # deno's analysis/code caches are SQLite DBs that embed timestamps
            # and non-deterministic page layout, so leaving them in the FOD
            # makes its hash vary run-to-run (and across platforms). Strip every
            # SQLite file; only the fetched module sources need to survive for
            # the offline `deno compile` in stage 2 — deno rebuilds the analysis
            # caches from those sources on demand.
            find "$out" -type f -exec sh -c '
              case "$(head -c 16 "$1")" in
                "SQLite format 3"*) rm -f "$1" ;;
              esac
            ' _ {} +
          '';
          outputHashMode = "recursive";
          outputHashAlgo = "sha256";
          # Reproducible across platforms now that the SQLite caches are gone.
          outputHash = "sha256-ZBnclK4gr3dliXpsVLFkVhgX7KfdupBYrXWxwBs/iF8=";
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
