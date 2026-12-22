import type { AirportClass } from "@airline-career-sim/shared";

import { AIRPORT_CLASS_RADIUS, DEFAULT_AIRPORT_RADIUS } from "./mapData";

/** Distinct marker silhouettes drawn for each airport class. */
export type AirportMarkerShape =
  "diamond" | "circle" | "hexagon" | "square" | "ring" | "gateway" | "marker";

/** Visual role assigned to an airport marker. */
export type AirportMarkerTone = "home" | "unlocked" | "locked";

/** Resolved marker description used by tests and the SVG renderer. */
export interface AirportMarkerDescriptor {
  shape: AirportMarkerShape;
  tone: AirportMarkerTone;
  size: number;
  dashed: boolean;
  ringed: boolean;
}

/** Minimum zoom where a label also shows the full airport name instead of only its code. */
export const AIRPORT_FULL_NAME_ZOOM = 7.2;

const SHAPE_BY_CLASS: Record<AirportClass, AirportMarkerShape> = {
  airstrip: "diamond",
  community: "circle",
  regional: "hexagon",
  commercial: "square",
  major: "ring",
  "global-gateway": "gateway"
};

/**
 * Returns the marker silhouette for a curated airport class.
 *
 * @param airportClass - Curated airport class, when available.
 * @returns Distinct marker shape; unclassified airports get the generic marker.
 */
export function getAirportMarkerShape(airportClass?: AirportClass): AirportMarkerShape {
  return airportClass ? SHAPE_BY_CLASS[airportClass] : "marker";
}

/**
 * Resolves the marker shape, tone, size, and stroke style for one airport.
 *
 * Home bases use the airline livery tone, unlocked airports use a solid pale marker,
 * and locked airports use a smaller dashed outline marker.
 *
 * @param airport - Airport class, unlock state, and home-base flag.
 * @returns Marker descriptor for rendering and behavior tests.
 */
export function describeAirportMarker(airport: {
  airportClass?: AirportClass;
  unlocked: boolean;
  isHome: boolean;
}): AirportMarkerDescriptor {
  const shape = getAirportMarkerShape(airport.airportClass);
  const baseSize = airport.airportClass
    ? AIRPORT_CLASS_RADIUS[airport.airportClass]
    : DEFAULT_AIRPORT_RADIUS;
  if (airport.isHome) {
    return {
      shape,
      tone: "home",
      size: Math.max(26, baseSize * 2.8),
      dashed: false,
      ringed: true
    };
  }
  if (airport.unlocked) {
    return {
      shape,
      tone: "unlocked",
      size: Math.max(18, baseSize * 2.2),
      dashed: false,
      ringed: false
    };
  }
  return {
    shape,
    tone: "locked",
    size: Math.max(15, baseSize * 1.8),
    dashed: true,
    ringed: false
  };
}

/**
 * Decides whether the full airport name should appear alongside the code.
 *
 * Codes stay compact at normal zooms. Full names appear when the airport is selected or
 * when the map is zoomed in far enough. Hover and focus reveal the name through CSS.
 *
 * @param zoom - Current map zoom.
 * @param selected - Whether the airport is currently selected.
 * @returns True when the full name should be shown.
 */
export function shouldShowAirportFullName(zoom: number, selected = false): boolean {
  return selected || zoom >= AIRPORT_FULL_NAME_ZOOM;
}
