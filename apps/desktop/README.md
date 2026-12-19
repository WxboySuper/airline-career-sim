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
