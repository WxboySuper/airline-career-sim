import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { aircraftTypes } from "@airline-career-sim/game-data";

import {
  AIRCRAFT_ART_SPECS,
  AircraftArt,
  FALLBACK_AIRCRAFT_ART_SPEC,
  getAircraftArtSpec
} from "./AircraftArt";

describe("aircraft art coverage", () => {
  it("provides an original top-down spec for every aircraft type in game-data", () => {
    expect(aircraftTypes.length).toBeGreaterThanOrEqual(12);
    for (const aircraftType of aircraftTypes) {
      const spec = AIRCRAFT_ART_SPECS[aircraftType.id];
      expect(spec, aircraftType.id).toBeDefined();
      if (!spec) continue;
      expect(spec.label).toBe(aircraftType.name);
      expect(spec.top.wingSpan).toBeGreaterThan(0);
    }
  });

  it("gives every aircraft type a visibly different airframe silhouette", () => {
    const topSignatures = new Set<string>();
    for (const aircraftType of aircraftTypes) {
      const spec = getAircraftArtSpec(aircraftType.id);
      topSignatures.add(JSON.stringify(spec.top));
    }
    expect(topSignatures.size).toBe(aircraftTypes.length);
    expect(FALLBACK_AIRCRAFT_ART_SPEC.aircraftTypeId).toBe("aircraft-type:unknown");
  });

  it("falls back safely for an unknown aircraft type", () => {
    expect(getAircraftArtSpec("aircraft-type:unknown")).toBe(FALLBACK_AIRCRAFT_ART_SPEC);
  });

  it("renders a livery-tinted top-down drawing", () => {
    const top = renderToStaticMarkup(
      createElement(AircraftArt, {
        aircraftTypeId: "aircraft-type:kestrel-k32-range",
        livery: { colorId: "magenta", emblemId: "ridge" }
      })
    );

    expect(top).toContain("#C04BD6");
    expect(top).toContain('viewBox="0 0 120 120"');
  });

  it("draws different markup for different aircraft types", () => {
    const draw = (aircraftTypeId: string) =>
      renderToStaticMarkup(createElement(AircraftArt, { aircraftTypeId }));

    expect(draw("aircraft-type:aster-a8-courier")).not.toBe(draw("aircraft-type:vela-vj86-arc"));
  });
});
