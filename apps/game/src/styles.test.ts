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

  it("defaults .game-shell to a single-column grid and reflows to two columns at min-width: 48rem (WCAG C32)", () => {
    const [baseSection, mediaSection = ""] = stylesCss.split("@media (min-width: 48rem)");

    expect(baseSection).toMatch(
      /\.game-shell\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/
    );
    expect(baseSection).toMatch(/\.ops-header\s*\{[^}]*border-bottom:\s*1px solid #2d3847;/);
    expect(baseSection).not.toMatch(/\.ops-header\s*\{[^}]*border-right:/);

    expect(mediaSection).toMatch(
      /\.game-shell\s*\{[^}]*grid-template-columns:\s*minmax\(220px,\s*320px\)\s+minmax\(0,\s*1fr\);/
    );
    expect(mediaSection).toMatch(/\.ops-header\s*\{[^}]*border-bottom:\s*0;/);
    expect(mediaSection).toMatch(/\.ops-header\s*\{[^}]*border-right:\s*1px solid #2d3847;/);
  });

  it("uses shared fluid spacing and typography tokens instead of fixed padding and heading sizes", () => {
    expect(stylesCss).toContain("padding: var(--space-header-padding);");
    expect(stylesCss).toContain("padding: var(--space-panel-padding);");
    expect(stylesCss).toContain("font-size: var(--text-heading-md);");
    expect(stylesCss).toContain("font-size: var(--text-heading-lg);");
    expect(stylesCss).toContain("font-size: var(--text-body);");
  });

  it("does not clip overflow or hide content across breakpoints (WCAG F102)", () => {
    expect(stylesCss).not.toMatch(/overflow-x:\s*hidden/);
    expect(stylesCss).not.toMatch(/display:\s*none/);
    expect(stylesCss).not.toMatch(/visibility:\s*hidden/);
  });
});
