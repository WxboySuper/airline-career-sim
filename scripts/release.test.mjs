import { describe, expect, it } from "vitest";

import { devVersion, isNewer, updaterManifest } from "./release.mjs";

describe("release versions", () => {
  it("orders dev builds by number and puts the stable release after them", () => {
    expect(isNewer("0.1.0-dev.10", "0.1.0-dev.9")).toBe(true);
    expect(isNewer("0.1.0", "0.1.0-dev.99")).toBe(true);
    expect(isNewer("0.1.1-dev.1", "0.1.0")).toBe(true);
    expect(isNewer("0.1.0-dev.9", "0.1.0-dev.10")).toBe(false);
    expect(isNewer("0.1.0", "0.1.0")).toBe(false);
  });

  it("uses the config version until a stable release exists", () => {
    expect(devVersion("0.1.0", [""], 4)).toBe("0.1.0-dev.4");
    expect(devVersion("0.1.0", ["v0.1.0-dev.3"], 4)).toBe("0.1.0-dev.4");
  });

  it("moves dev builds past the newest stable release", () => {
    const version = devVersion("0.1.0", ["v0.1.0", "v0.2.0", "updater"], 7);
    expect(version).toBe("0.2.1-dev.7");
    expect(isNewer(version, "0.2.0")).toBe(true);
  });

  it("keeps a config version that was raised by hand", () => {
    expect(devVersion("1.0.0", ["v0.2.0"], 2)).toBe("1.0.0-dev.2");
  });

  it("describes the Windows download for the updater", () => {
    const manifest = updaterManifest({
      version: "0.1.0-dev.4",
      signature: "sig",
      url: "https://example.invalid/setup.exe",
      date: "2026-12-21T00:00:00.000Z"
    });
    expect(manifest.platforms["windows-x86_64"]).toEqual({
      signature: "sig",
      url: "https://example.invalid/setup.exe"
    });
    expect(() => updaterManifest({ ...manifest, version: "latest" })).toThrow(/Unsupported/);
  });
});
