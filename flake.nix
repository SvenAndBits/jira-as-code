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
        # populated cache is pinned by depsHash. Regenerate depsHash whenever
        # deno.lock changes — see CONTRIBUTING.md "Updating the Nix flake".
        denoDeps = pkgs.stdenvNoCC.mkDerivation {
          pname = "jac-deno-deps";
          inherit version;
          src = ./.;
          nativeBuildInputs = [ pkgs.deno ];
          dontInstall = true;
          buildPhase = ''
            export DENO_DIR="$out"
            deno cache --lock=deno.lock main.ts
          '';
          outputHashMode = "recursive";
          outputHashAlgo = "sha256";
          outputHash = "sha256-UWfaB+7eETb3znL67camOBhW7dTpQNvG+VfQ8a/OHMM=";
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
