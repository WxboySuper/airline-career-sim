// @vitest-environment node
/// <reference types="node" />
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");

const ruleBody = (selector: string): string => {
  const start = css.indexOf(`\n${selector} {`);
  return start < 0 ? "" : css.slice(start, css.indexOf("}", start));
};

describe("founding step fields", () => {
  it("leaves dropdowns tall enough to show the chosen option", () => {
    const fixedSelectHeight = /height:\s*36px/.test(ruleBody("select.field__input"));
    const enlargedSteps = /font-size:\s*22px/.test(ruleBody(".step .field__input"));

    if (fixedSelectHeight && enlargedSteps) {
      expect(ruleBody(".step select.field__input")).toMatch(/height:\s*auto/);
    }
  });
});
