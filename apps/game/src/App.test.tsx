import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { App } from "./App";

describe("game app", () => {
  it("exports the game app component", () => {
    expect(App).toBeTypeOf("function");
  });

  it("renders the full-screen offline map shell", () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('class="game-shell"');
    expect(markup).toContain('class="ops-map"');
    expect(markup).toContain("Natural Earth (public domain)");
  });
});
