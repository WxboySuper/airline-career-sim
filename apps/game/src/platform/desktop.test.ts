import { afterEach, describe, expect, it, vi } from "vitest";

import { desktopQuit } from "./desktop";

describe("desktop quit", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is unavailable in a browser, so no Quit entry is offered", () => {
    expect(desktopQuit()).toBeUndefined();
  });

  it("asks the desktop shell to close the main window", () => {
    const invoke = vi.fn(async () => undefined);
    vi.stubGlobal("__TAURI_INTERNALS__", { invoke });

    desktopQuit()?.();

    expect(invoke).toHaveBeenCalledWith("plugin:window|close", { label: "main" });
  });
});
