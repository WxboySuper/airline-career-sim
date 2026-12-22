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
  it("provides an original top-down and side spec for every aircraft type in game-data", () => {
    expect(aircraftTypes.length).toBeGreaterThanOrEqual(12);
    for (const aircraftType of aircraftTypes) {
      const spec = AIRCRAFT_ART_SPECS[aircraftType.id];
      expect(spec, aircraftType.id).toBeDefined();
      if (!spec) continue;
      expect(spec.label).toBe(aircraftType.name);
      expect(spec.top.wingSpan).toBeGreaterThan(0);
      expect(spec.side.noseX).toBeGreaterThan(spec.side.tailX);
    }
  });

  it("gives every aircraft type a visibly different airframe silhouette", () => {
    const topSignatures = new Set<string>();
    const sideSignatures = new Set<string>();
    for (const aircraftType of aircraftTypes) {
      const spec = getAircraftArtSpec(aircraftType.id);
      topSignatures.add(JSON.stringify(spec.top));
      sideSignatures.add(JSON.stringify(spec.side));
    }
    expect(topSignatures.size).toBe(aircraftTypes.length);
    expect(sideSignatures.size).toBe(aircraftTypes.length);
    expect(FALLBACK_AIRCRAFT_ART_SPEC.aircraftTypeId).toBe("aircraft-type:unknown");
  });

  it("falls back safely for an unknown aircraft type", () => {
    expect(getAircraftArtSpec("aircraft-type:unknown")).toBe(FALLBACK_AIRCRAFT_ART_SPEC);
  });

  it("renders livery-tinted side and top drawings with the tail emblem", () => {
    const livery = { colorId: "magenta" as const, emblemId: "ridge" as const };
    const side = renderToStaticMarkup(
      createElement(AircraftArt, {
        aircraftTypeId: "aircraft-type:kestrel-k32-range",
        variant: "side",
        livery,
        title: "Kestrel K-32 Range side profile"
      })
    );
    const top = renderToStaticMarkup(
      createElement(AircraftArt, {
        aircraftTypeId: "aircraft-type:kestrel-k32-range",
        variant: "top",
        livery
      })
    );

    expect(side).toContain("Kestrel K-32 Range side profile");
    expect(side).toContain("#C04BD6");
    expect(top).toContain("#C04BD6");
    expect(top).toContain('viewBox="0 0 120 120"');
    expect(side).toContain('viewBox="0 0 240 96"');
  });

  it("draws different markup for different aircraft types", () => {
    const courier = renderToStaticMarkup(
      createElement(AircraftArt, {
        aircraftTypeId: "aircraft-type:aster-a8-courier",
        variant: "side"
      })
    );
    const arc = renderToStaticMarkup(
      createElement(AircraftArt, {
        aircraftTypeId: "aircraft-type:vela-vj86-arc",
        variant: "side"
      })
    );
    const courierTop = renderToStaticMarkup(
      createElement(AircraftArt, {
        aircraftTypeId: "aircraft-type:aster-a8-courier",
        variant: "top"
      })
    );
    const arcTop = renderToStaticMarkup(
      createElement(AircraftArt, {
        aircraftTypeId: "aircraft-type:vela-vj86-arc",
        variant: "top"
      })
    );

    expect(courier).not.toBe(arc);
    expect(courierTop).not.toBe(arcTop);
  });
});

describe("side profile tail fin", () => {
  it("sits on the fuselage for every aircraft type instead of floating above it", () => {
    for (const [aircraftTypeId, spec] of Object.entries(AIRCRAFT_ART_SPECS)) {
      const side = spec.side;
      const markup = renderToStaticMarkup(
        createElement(AircraftArt, { aircraftTypeId, variant: "side" })
      );
      const fin = new RegExp(
        `d="M ${side.tailX + 10} ([\\d.]+) L \\S+ \\S+ L \\S+ \\S+ L ${side.tailX + 42} ([\\d.]+) Z"`
      ).exec(markup);
      expect(fin, aircraftTypeId).not.toBeNull();

      const top = side.bodyY - side.bodyHeight / 2;
      const tailY = side.bodyY - side.tailRise;
      const noseInset = { blunt: 26, round: 38 }[side.noseStyle as "blunt" | "round"] ?? 50;
      const endX = side.noseX - noseInset;
      const surfaceAt = (x: number) =>
        tailY + ((top - tailY) * (x - side.tailX)) / (endX - side.tailX);

      expect(Number(fin?.[1]), aircraftTypeId).toBeGreaterThanOrEqual(surfaceAt(side.tailX + 10));
      expect(Number(fin?.[2]), aircraftTypeId).toBeGreaterThanOrEqual(surfaceAt(side.tailX + 42));
    }
  });
});
