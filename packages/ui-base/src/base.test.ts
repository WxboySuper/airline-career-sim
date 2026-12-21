import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const srcDir = dirname(fileURLToPath(import.meta.url));
const pkgDir = resolve(srcDir, "..");

const packageJson = JSON.parse(readFileSync(resolve(pkgDir, "package.json"), "utf8")) as {
  name: string;
  dependencies?: Record<string, string>;
  exports: Record<string, string>;
};
const baseCss = readFileSync(resolve(srcDir, "base.css"), "utf8");
const tokensCss = readFileSync(resolve(srcDir, "tokens.css"), "utf8");

describe("@airline-career-sim/ui-base", () => {
  it("stays strictly CSS-only with no runtime JS dependencies", () => {
    expect(packageJson.name).toBe("@airline-career-sim/ui-base");
    expect(packageJson.dependencies).toBeUndefined();
    expect(packageJson.exports["./base.css"]).toBe("./src/base.css");
    expect(packageJson.exports["./tokens.css"]).toBe("./src/tokens.css");
  });

  it("defines global border-box sizing, zero body margin, and safe text wrapping", () => {
    expect(baseCss).toContain('@import "./tokens.css";');
    expect(baseCss).toMatch(
      /\*\s*,\s*\*::before\s*,\s*\*::after\s*\{[^}]*box-sizing:\s*border-box;/
    );
    expect(baseCss).toMatch(/body\s*\{[^}]*margin:\s*0;/);
    expect(baseCss).toMatch(/body\s*\{[^}]*overflow-wrap:\s*break-word;/);
  });

  it("provides fluid clamp() spacing tokens for shell, panel, and header padding", () => {
    expect(tokensCss).toMatch(/--space-shell-padding:\s*clamp\([^)]+\);/);
    expect(tokensCss).toMatch(/--space-panel-padding:\s*clamp\([^)]+\);/);
    expect(tokensCss).toMatch(/--space-header-padding:\s*clamp\([^)]+\);/);
    expect(tokensCss).toMatch(/--space-stack-gap:\s*clamp\([^)]+\);/);
  });

  it("provides fluid typography tokens combining rem and vw for WCAG 2.2 SC 1.4.4 text scaling", () => {
    const fluidTypeTokens = [
      "--text-body",
      "--text-heading-md",
      "--text-heading-lg",
      "--text-display"
    ];

    for (const token of fluidTypeTokens) {
      const pattern = new RegExp(`${token}:\\s*clamp\\([^)]*rem[^)]*\\+[^)]*vw[^)]*\\);`);
      expect(tokensCss).toMatch(pattern);
    }
  });

  it("supports WCAG 2.2 Technique C31 via a wrapping Flexbox toolbar utility", () => {
    expect(baseCss).toMatch(/\.ui-toolbar[\s\S]*?\{[^}]*display:\s*flex;/);
    expect(baseCss).toMatch(/\.ui-toolbar[\s\S]*?\{[^}]*flex-wrap:\s*wrap;/);
  });

  it("never masks overflow with overflow-x: hidden or hides content with display: none", () => {
    const combined = `${tokensCss}\n${baseCss}`;
    expect(combined).not.toMatch(/overflow-x:\s*hidden/);
    expect(combined).not.toMatch(/display:\s*none/);
  });
});
