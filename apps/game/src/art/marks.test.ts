import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { AirportClass } from "@airline-career-sim/shared";

import { TAIL_EMBLEM_PRESETS } from "../identity/livery";
import { AirportMarker } from "./AirportMarker";
import { TailEmblem } from "./TailEmblem";

const ALL_CLASSES: readonly AirportClass[] = [
  "airstrip",
  "community",
  "regional",
  "commercial",
  "major",
  "global-gateway"
];

describe("original SVG marks", () => {
  it("draws a different tail emblem SVG for every emblem preset", () => {
    const marks = TAIL_EMBLEM_PRESETS.map((preset) =>
      renderToStaticMarkup(createElement(TailEmblem, { emblemId: preset.id, title: preset.name }))
    );
    expect(new Set(marks).size).toBe(TAIL_EMBLEM_PRESETS.length);
    for (const mark of marks) {
      expect(mark).toContain('viewBox="0 0 32 32"');
      expect(mark).toContain("currentColor");
    }
  });

  it("draws different airport markers by class, lock state, and home state", () => {
    const byClass = ALL_CLASSES.map((airportClass) =>
      renderToStaticMarkup(
        createElement(AirportMarker, {
          airportClass,
          unlocked: true,
          isHome: false
        })
      )
    );
    expect(new Set(byClass).size).toBe(ALL_CLASSES.length);

    const unlocked = renderToStaticMarkup(
      createElement(AirportMarker, {
        airportClass: "regional",
        unlocked: true,
        isHome: false
      })
    );
    const locked = renderToStaticMarkup(
      createElement(AirportMarker, {
        airportClass: "regional",
        unlocked: false,
        isHome: false
      })
    );
    const home = renderToStaticMarkup(
      createElement(AirportMarker, {
        airportClass: "regional",
        unlocked: true,
        isHome: true,
        livery: { colorId: "violet", emblemId: "cedar" }
      })
    );
    expect(locked).toContain("stroke-dasharray");
    expect(locked).not.toBe(unlocked);
    expect(home).toContain("#7A5AF8");
    expect(home).not.toBe(unlocked);
  });
});
