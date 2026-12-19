# Desktop app prerequisites and development

Install Node.js, pnpm, Rust stable, and the platform's Tauri prerequisites. On Windows, install Microsoft C++ Build Tools and WebView2.

From the repository root, run:

```sh
pnpm install
pnpm --filter @airline-career-sim/desktop dev
```

The desktop window loads the game Vite server at `127.0.0.1:5174`. To produce a local native build without installers, run `pnpm --filter @airline-career-sim/desktop build`.
