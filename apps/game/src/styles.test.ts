// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const appSource = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");

const ruleBody = (selector: string): string => {
  const start = css.indexOf(`\n${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
};

describe("game responsive styles", () => {
  it("imports the shared base stylesheet before local app styles", () => {
    const baseImportIndex = appSource.indexOf('import "@airline-career-sim/ui-base/base.css";');
    const localImportIndex = appSource.indexOf('import "./styles.css";');

    expect(baseImportIndex).toBeGreaterThanOrEqual(0);
    expect(localImportIndex).toBeGreaterThan(baseImportIndex);
  });

  it("uses the shared font-family token from @airline-career-sim/ui-base", () => {
    expect(css).toContain("font-family: var(--font-sans);");
    expect(css).not.toMatch(/--font-sans:/);
  });

  it("keeps the full-screen map shell layout", () => {
    expect(css).toMatch(/\.game-shell\s*\{[^}]*position:\s*fixed;/);
    expect(css).toMatch(/\.ops-map\s*\{[^}]*width:\s*100%;/);
  });
});

describe("founding step fields", () => {
  it("leaves dropdowns tall enough to show the chosen option", () => {
    const fixedSelectHeight = /height:\s*36px/.test(ruleBody("select.field__input"));
    const enlargedSteps = /font-size:\s*22px/.test(ruleBody(".step .field__input"));

    if (fixedSelectHeight && enlargedSteps) {
      expect(ruleBody(".step select.field__input")).toMatch(/height:\s*auto/);
    }
  });
});
