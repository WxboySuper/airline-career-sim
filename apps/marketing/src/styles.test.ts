import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const srcDir = dirname(fileURLToPath(import.meta.url));
const appSource = readFileSync(resolve(srcDir, "App.tsx"), "utf8");
const stylesCss = readFileSync(resolve(srcDir, "styles.css"), "utf8");

describe("marketing responsive styles", () => {
  it("imports the shared base stylesheet before local app styles", () => {
    const baseImportIndex = appSource.indexOf('import "@airline-career-sim/ui-base/base.css";');
    const localImportIndex = appSource.indexOf('import "./styles.css";');

    expect(baseImportIndex).toBeGreaterThanOrEqual(0);
    expect(localImportIndex).toBeGreaterThan(baseImportIndex);
  });

  it("uses shared fluid spacing and typography tokens while preserving centered 760px max-width", () => {
    expect(stylesCss).toMatch(/\.marketing-shell\s*\{[^}]*max-width:\s*760px;/);
    expect(stylesCss).toMatch(/\.marketing-shell\s*\{[^}]*margin-inline:\s*auto;/);
    expect(stylesCss).toMatch(
      /\.marketing-shell\s*\{[^}]*padding:\s*var\(--space-shell-padding\);/
    );
    expect(stylesCss).toMatch(
      /\.marketing-shell\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/
    );
    expect(stylesCss).toContain("font-size: var(--text-display);");
    expect(stylesCss).toContain("font-size: var(--text-eyebrow);");
    expect(stylesCss).toContain("font-size: var(--text-body);");
    expect(stylesCss).not.toContain("padding: 4rem;");
  });

  it("does not clip overflow or hide content across breakpoints (WCAG F102)", () => {
    expect(stylesCss).not.toMatch(/overflow-x:\s*hidden/);
    expect(stylesCss).not.toMatch(/display:\s*none/);
    expect(stylesCss).not.toMatch(/visibility:\s*hidden/);
  });
});
