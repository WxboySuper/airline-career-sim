import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const srcDir = dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(resolve(srcDir, "App.tsx"), "utf8");
const stylesCss = readFileSync(resolve(srcDir, "styles.css"), "utf8");

describe("game responsive styles", () => {
  it("imports the shared base stylesheet before local app styles", () => {
    const baseImportIndex = appSource.indexOf('import "@airline-career-sim/ui-base/base.css";');
    const localImportIndex = appSource.indexOf('import "./styles.css";');

    expect(baseImportIndex).toBeGreaterThanOrEqual(0);
    expect(localImportIndex).toBeGreaterThan(baseImportIndex);
  });

  it("uses the shared font-family token from @airline-career-sim/ui-base", () => {
    expect(stylesCss).toContain("font-family: var(--font-sans);");
  });

  it("keeps the full-screen map shell layout without hiding content via CSS", () => {
    expect(stylesCss).toMatch(/\.game-shell\s*\{[^}]*position:\s*fixed;/);
    expect(stylesCss).toMatch(/\.ops-map\s*\{[^}]*width:\s*100%;/);
    expect(stylesCss).not.toMatch(/display:\s*none/);
    expect(stylesCss).not.toMatch(/visibility:\s*hidden/);
  });
});
