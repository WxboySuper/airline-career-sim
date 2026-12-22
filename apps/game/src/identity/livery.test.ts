import { describe, expect, it } from "vitest";

import { DEFAULT_AIRLINE_LIVERY } from "@airline-career-sim/shared";

import {
  LIVERY_COLOR_PRESETS,
  TAIL_EMBLEM_PRESETS,
  getLiveryColorPreset,
  getTailEmblemPreset,
  resolveLivery
} from "./livery";

const relativeLuminance = (hex: string): number => {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map(
    (offset) => Number.parseInt(value.slice(offset, offset + 2), 16) / 255
  );
  const linear = channels.map((channel) =>
    channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0);
};

const contrastRatio = (first: string, second: string): number => {
  const lighter = Math.max(relativeLuminance(first), relativeLuminance(second));
  const darker = Math.min(relativeLuminance(first), relativeLuminance(second));
  return (lighter + 0.05) / (darker + 0.05);
};

describe("airline livery presets", () => {
  it("offers at least eight distinct primary colors and six distinct tail emblems", () => {
    expect(LIVERY_COLOR_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(TAIL_EMBLEM_PRESETS.length).toBeGreaterThanOrEqual(6);
    expect(new Set(LIVERY_COLOR_PRESETS.map((preset) => preset.id)).size).toBe(
      LIVERY_COLOR_PRESETS.length
    );
    expect(new Set(LIVERY_COLOR_PRESETS.map((preset) => preset.color)).size).toBe(
      LIVERY_COLOR_PRESETS.length
    );
    expect(new Set(TAIL_EMBLEM_PRESETS.map((preset) => preset.id)).size).toBe(
      TAIL_EMBLEM_PRESETS.length
    );
  });

  it("keeps every livery preset cool and readable on graphite", () => {
    for (const preset of LIVERY_COLOR_PRESETS) {
      const value = preset.color.replace("#", "");
      const red = Number.parseInt(value.slice(0, 2), 16);
      const blue = Number.parseInt(value.slice(4, 6), 16);
      expect(blue).toBeGreaterThanOrEqual(red);
      expect(contrastRatio(preset.color, "#0B0F12")).toBeGreaterThan(2.4);
      expect(contrastRatio(preset.color, preset.ink)).toBeGreaterThan(2.4);
    }
  });

  it("resolves saved liveries and gives old saves the default identity", () => {
    const fallback = resolveLivery(undefined);
    expect(fallback.colorId).toBe(DEFAULT_AIRLINE_LIVERY.colorId);
    expect(fallback.emblemId).toBe(DEFAULT_AIRLINE_LIVERY.emblemId);
    expect(fallback.color).toBe(getLiveryColorPreset("cobalt").color);

    const chosen = resolveLivery({ colorId: "violet", emblemId: "cedar" });
    expect(chosen).toMatchObject({
      colorId: "violet",
      emblemId: "cedar",
      colorName: "Violet",
      emblemName: "Cedar",
      color: "#7A5AF8"
    });
    expect(getTailEmblemPreset("cedar").name).toBe("Cedar");
  });
});
