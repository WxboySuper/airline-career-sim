# Desktop app

Tauri v2 shell around the game client in `apps/game`. It does not copy any client code.

## Prerequisites

Node.js, pnpm, Rust stable, and the platform's Tauri prerequisites. On Windows, install the Microsoft C++ Build Tools and WebView2.

## Dev loop

From the repository root:

```sh
pnpm install
pnpm --filter @airline-career-sim/desktop desktop:dev
```

The window loads the game's Vite server at `127.0.0.1:5174`. For a local native build without installers, run `pnpm --filter @airline-career-sim/desktop desktop:build`.

The scripts are named `desktop:dev` and `desktop:build` so recursive `pnpm build` runs in CI do not need Rust.

## Releases and updates

- A prerelease `vX.Y.Z-dev.N` with a Windows installer is cut from `main` every 6 hours when there is something new, or by hand from the Dev Release workflow ("Run workflow"). Merging alone does not release. The interval is the cron line in `.github/workflows/dev-release.yml`.
- Publishing a release by hand with a `vX.Y.Z` tag builds and attaches the installer to it.
- The installed app reads `latest.json` from the `updater` release and offers newer builds on the title screen.
- Updates are signed with the `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` repository secrets. If the key is lost, installed apps cannot update and must be reinstalled.
