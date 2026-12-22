import { afterEach, describe, expect, it, vi } from "vitest";

import { findUpdate } from "./updater";

const check = vi.fn();
const relaunch = vi.fn(async () => undefined);
vi.mock("@tauri-apps/plugin-updater", () => ({ check: () => check() }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: () => relaunch() }));

describe("desktop updates", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("never checks in a browser", async () => {
    await expect(findUpdate()).resolves.toBeUndefined();
    expect(check).not.toHaveBeenCalled();
  });

  it("offers nothing when the game is current", async () => {
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    check.mockResolvedValue(null);

    await expect(findUpdate()).resolves.toBeUndefined();
  });

  it("installs the newer build with progress and reopens the game", async () => {
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    check.mockResolvedValue({
      version: "0.1.0-dev.2",
      downloadAndInstall: async (onEvent: (event: unknown) => void) => {
        onEvent({ event: "Started", data: { contentLength: 200 } });
        onEvent({ event: "Progress", data: { chunkLength: 50 } });
        onEvent({ event: "Progress", data: { chunkLength: 150 } });
        onEvent({ event: "Finished" });
      }
    });
    const progress: number[] = [];

    const update = await findUpdate();
    await update?.install((percent) => progress.push(percent));

    expect(update?.version).toBe("0.1.0-dev.2");
    expect(progress).toEqual([25, 100]);
    expect(relaunch).toHaveBeenCalledOnce();
  });
});
