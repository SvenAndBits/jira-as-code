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

        # Deno's DENO_DIR cache is not byte-reproducible across platforms — its
        # SQLite analysis caches embed platform/path data — so the
        # jac-deno-deps fixed-output derivation needs one hash per system.
        # Regenerate the entry for your system whenever deno.lock changes —
        # see CONTRIBUTING.md "Updating the Nix flake".
        denoDepsHashes = {
          aarch64-darwin = "sha256-UWfaB+7eETb3znL67camOBhW7dTpQNvG+VfQ8a/OHMM=";
          x86_64-linux = "sha256-8oS9qDzry1Hf94Fl2KXRv8sfyCwAO4wS6vaqAsEAfAs=";
        };
        denoDepsHash =
          denoDepsHashes.${system} or (throw ''
            jac flake: no jac-deno-deps hash for '${system}'. Set outputHash to
            all A's, run `nix build .#jac`, and add the printed hash to
            denoDepsHashes in flake.nix (see CONTRIBUTING.md).'');

        # Stage 1 — fetch all Deno deps (JSR + npm) into DENO_DIR.
        # Network is only permitted in a fixed-output derivation, so the
        # populated cache is pinned by denoDepsHash.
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
          outputHash = denoDepsHash;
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
