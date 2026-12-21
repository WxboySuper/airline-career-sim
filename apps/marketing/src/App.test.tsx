import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { App } from "./App";

describe("marketing app", () => {
  it("exports the placeholder app component", () => {
    expect(App).toBeTypeOf("function");
  });

  it("preserves all visible text and semantic structure for reflow", () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<main class="marketing-shell">');
    expect(html).toContain("Open-world airline career simulator");
    expect(html).toContain("Build a tiny air service into a serious regional carrier.");
    expect(html).toContain(
      "This placeholder marketing site is reserved for public project information while the simulation trunk is built."
    );
  });
});
