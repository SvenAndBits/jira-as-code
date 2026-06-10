# Contributing

## Updating the Nix flake

The flake builds `jac` in two stages (see `flake.nix`):

1. **`jac-deno-deps`** — a *fixed-output derivation* that runs `deno cache` to
   download every JSR + npm dependency into `DENO_DIR`. Network access is only
   allowed inside an FOD, so its contents are pinned by a hash.
2. **`jac`** — an offline derivation that runs `deno compile --cached-only`
   against that cache to produce the standalone binary.

`DENO_DIR` is **not byte-reproducible across platforms** (its SQLite analysis
caches embed platform/path data), so the hash differs per system. `flake.nix`
keeps a `denoDepsHashes` map keyed by system; an unlisted system throws with
instructions. **Any change to the dependency set must be followed by
regenerating the hash for each system you build on.** This happens whenever you
edit the `imports` in `deno.json` or `deno.lock` changes.

### Procedure

1. Change deps as usual (`deno.json` / `deno.lock`).
2. Invalidate the hash for your system in `flake.nix` — set its entry in
   `denoDepsHashes` to all `A`s (add the entry if your system is missing):

   ```nix
   denoDepsHashes = {
     aarch64-darwin = "sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
     # …
   };
   ```

3. Build — it fails with the correct hash:

   ```sh
   nix build .#jac
   # error: hash mismatch ...
   #          specified: sha256-AAAA...
   #             got:    sha256-<the real hash>
   ```

4. Paste the `got:` value into your system's entry and rebuild — it should
   succeed:

   ```sh
   nix build .#jac
   ./result/bin/jac --version
   ```

5. Repeat on each target platform (notably Linux CI) so every entry in
   `denoDepsHashes` is current.
6. Commit `flake.nix` (and `flake.lock` if `nix flake update` changed it)
   together with the dependency change.

> The all-`A`s sentinel is just a convenient always-wrong hash. `nix` prints
> the real one on mismatch; there is no separate "compute the hash" command to
> run.

### Bumping nixpkgs (and `acli` / `difftastic`)

`acli` and `difftastic` come from nixpkgs, so their versions follow the pinned
`nixpkgs` input. To move them:

```sh
nix flake update            # bump all inputs
# or just nixpkgs:
nix flake update nixpkgs
nix develop --command acli --version   # verify
```

Commit the updated `flake.lock`.

## Local development

```sh
./jac --help            # run from source via deno
deno task check         # type-check
deno task lint
deno task bundle        # compile a standalone binary (non-Nix)
nix build .#jac         # compile via the flake
nix develop             # dev shell with jac + acli + difftastic on PATH
```
