# Contributing

## Updating the Nix flake

The flake builds `jac` in two stages (see `flake.nix`):

1. **`jac-deno-deps`** — a *fixed-output derivation* that runs `deno cache` to
   download every JSR + npm dependency into `DENO_DIR`. Network access is only
   allowed inside an FOD, so its contents are pinned by a hash.
2. **`jac`** — an offline derivation that runs `deno compile --cached-only`
   against that cache to produce the standalone binary.

`deno cache` also writes rebuildable caches into `DENO_DIR` — SQLite
analysis/code DBs (plus `-wal`/`-shm` sidecars) and a `gen/` transpile cache.
The DBs embed timestamps and OS-dependent page layout, so leaving them in the
FOD would make `outputHash` vary run-to-run and across platforms. The
buildPhase therefore keeps **only** the fetched module sources (`remote/` +
`npm/`) and deletes everything else. Those sources are pure JS and identical
everywhere, so a **single** `outputHash` works on all systems; stage 2's
offline `deno compile` regenerates the caches from them on demand.

Because stage 1 is hash-pinned, **any change to the dependency set must be
followed by regenerating `outputHash`.** This happens whenever you edit the
`imports` in `deno.json` or `deno.lock` changes.

### Procedure

1. Change deps as usual (`deno.json` / `deno.lock`).
2. Invalidate the pinned hash in `flake.nix` — set `outputHash` on the
   `denoDeps` derivation to all `A`s:

   ```nix
   outputHash = "sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
   ```

3. Build — it fails with the correct hash:

   ```sh
   nix build .#jac
   # error: hash mismatch ...
   #          specified: sha256-AAAA...
   #             got:    sha256-<the real hash>
   ```

4. Paste the `got:` value into `outputHash` and rebuild — it should succeed:

   ```sh
   nix build .#jac
   ./result/bin/jac --version
   ```

5. Commit `flake.nix` (and `flake.lock` if `nix flake update` changed it)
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
