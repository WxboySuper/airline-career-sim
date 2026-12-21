import type { AirportClass } from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import {
  AIRPORT_FULL_NAME_ZOOM,
  describeAirportMarker,
  getAirportMarkerShape,
  shouldShowAirportFullName
} from "./airportMarkers";

const ALL_CLASSES: readonly AirportClass[] = [
  "airstrip",
  "community",
  "regional",
  "commercial",
  "major",
  "global-gateway"
];

describe("airport marker descriptors", () => {
  it("gives each airport class its own original marker shape", () => {
    const shapes = ALL_CLASSES.map((airportClass) => getAirportMarkerShape(airportClass));
    expect(new Set(shapes).size).toBe(ALL_CLASSES.length);
    expect(getAirportMarkerShape(undefined)).toBe("marker");
    expect(shapes).not.toContain("marker");
  });

  it("distinguishes home, unlocked, and locked markers", () => {
    const home = describeAirportMarker({ airportClass: "regional", unlocked: true, isHome: true });
    const unlocked = describeAirportMarker({
      airportClass: "regional",
      unlocked: true,
      isHome: false
    });
    const locked = describeAirportMarker({
      airportClass: "regional",
      unlocked: false,
      isHome: false
    });

    expect(home).toMatchObject({ tone: "home", ringed: true, dashed: false });
    expect(unlocked).toMatchObject({ tone: "unlocked", ringed: false, dashed: false });
    expect(locked).toMatchObject({ tone: "locked", ringed: false, dashed: true });
    expect(home.size).toBeGreaterThan(unlocked.size);
    expect(unlocked.size).toBeGreaterThan(locked.size);
    expect(unlocked.shape).toBe(locked.shape);
  });

  it("sizes larger airport classes above smaller ones", () => {
    const airstrip = describeAirportMarker({
      airportClass: "airstrip",
      unlocked: true,
      isHome: false
    });
    const gateway = describeAirportMarker({
      airportClass: "global-gateway",
      unlocked: true,
      isHome: false
    });
    expect(gateway.size).toBeGreaterThan(airstrip.size);
    expect(gateway.shape).not.toBe(airstrip.shape);
  });

  it("shows the full airport name only when selected or zoomed in", () => {
    expect(shouldShowAirportFullName(5.4)).toBe(false);
    expect(shouldShowAirportFullName(5.4, true)).toBe(true);
    expect(shouldShowAirportFullName(AIRPORT_FULL_NAME_ZOOM - 0.01)).toBe(false);
    expect(shouldShowAirportFullName(AIRPORT_FULL_NAME_ZOOM)).toBe(true);
  });
});
