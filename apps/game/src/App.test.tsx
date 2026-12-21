import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { App } from "./App";

describe("game app", () => {
  it("exports the placeholder game component", () => {
    expect(App).toBeTypeOf("function");
  });

  it("preserves all visible text and semantic structure for reflow", () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('<main class="game-shell">');
    expect(html).toContain('<section class="ops-header">');
    expect(html).toContain("Founder Operations Desk");
    expect(html).toContain("Airline Career Simulator");
    expect(html).toContain('<section class="placeholder-panel">');
    expect(html).toContain("Game client placeholder");
    expect(html).toContain(
      "Large-screen simulator UI will be added after the core trunk systems are designed and tested."
    );
  });
});
