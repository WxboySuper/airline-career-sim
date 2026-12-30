import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/coverage/**",
      "node_modules/**",
      "apps/desktop/src-tauri/target/**",
      "apps/desktop/src-tauri/gen/**",
      "apps/server/migrations/**",
      "apps/server/src/prisma/*.d.ts"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["apps/*/src/**/*.{ts,tsx}", "apps/marketing/src/**/*.{ts.tsx}"],
    languageOptions: {
      globals: {
        document: "readonly",
        HTMLElement: "readonly",
        console: "readonly",
        fetch: "readonly",
        window: "readonly"
      }
    }
  },
  {
    files: ["apps/server/src/**/*.ts", "packages/*/src/**/*.ts", "**/*.config.{ts,js}"],
    languageOptions: {
      globals: {
        console: "readonly",
        process: "readonly"
      }
    }
  }
);
