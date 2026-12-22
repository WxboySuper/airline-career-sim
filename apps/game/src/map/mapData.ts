import type { AirportClass, AirportId } from "@airline-career-sim/shared";
import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import type { LayerSpecification, StyleSpecification } from "maplibre-gl";

import { buildGreatCircleCoordinates } from "./greatCircle";
import type { LonLat, MapAirport, MapRoute } from "./types";

/** Circle radius in pixels for each curated airport class. */
export const AIRPORT_CLASS_RADIUS: Record<AirportClass, number> = {
  airstrip: 3.2,
  community: 4.2,
  regional: 5.6,
  commercial: 7,
  major: 8.8,
  "global-gateway": 10.5
};

/** Fallback circle radius for airports without curated class data. */
export const DEFAULT_AIRPORT_RADIUS = 4.8;

/** Minimum zoom level where a label appears for each airport class. */
export const AIRPORT_CLASS_LABEL_ZOOM: Record<AirportClass, number> = {
  airstrip: 7.5,
  community: 6,
  regional: 5,
  commercial: 4.2,
  major: 3.5,
  "global-gateway": 3
};

/** Minimum zoom used for airports without curated class data. */
export const DEFAULT_AIRPORT_LABEL_ZOOM = 5;

/** Extra zoom levels required before naming a locked airport. */
export const LOCKED_AIRPORT_LABEL_ZOOM_OFFSET = 1.2;

/** Web Mercator center of the initial view, focused on the US Midwest. */
export const DEFAULT_MAP_CENTER: LonLat = { longitude: -88.8, latitude: 41.6 };

/** Initial zoom level for the full-screen Midwest view. */
export const DEFAULT_MAP_ZOOM = 5.4;

/** Zoom level used when focusing on a save's home airport. */
export const HOME_MAP_ZOOM = 6.6;

/** Layer IDs that respond to pointer clicks and hover. */
export const MAP_SELECTION_LAYER_IDS = ["airport-hit", "route-hit"] as const;

/** Local URLs for bundled Natural Earth GeoJSON assets. */
export interface NaturalEarthAssetUrls {
  land: string;
  lakes: string;
  rivers: string;
  countryBorders: string;
  stateBorders: string;
}

type AirportFeatureProperties = {
  entityKind: "airport";
  id: string;
  icao: string;
  iata: string;
  name: string;
  city: string;
  airportClass: AirportClass | "unclassified";
  unlocked: boolean;
  isHome: boolean;
  radius: number;
};

type RouteFeatureProperties = {
  entityKind: "route";
  id: string;
  originAirportId: string;
  destinationAirportId: string;
  originCode: string;
  destinationCode: string;
};

/** Typed airport FeatureCollection rendered by the Ops Map. */
export type AirportFeatureCollection = FeatureCollection<Point, AirportFeatureProperties>;

/** Typed route FeatureCollection rendered by the Ops Map. */
export type RouteFeatureCollection = FeatureCollection<LineString, RouteFeatureProperties>;

/**
 * Returns the circle radius used to size an airport on the map.
 *
 * @param airportClass - Curated airport class, when available.
 * @returns Radius in pixels.
 */
export function getAirportRadius(airportClass?: AirportClass): number {
  return airportClass ? AIRPORT_CLASS_RADIUS[airportClass] : DEFAULT_AIRPORT_RADIUS;
}

/**
 * Returns the minimum zoom at which an airport label appears.
 *
 * @param airportClass - Curated airport class, when available.
 * @param unlocked - Whether the airport is unlocked.
 * @returns Zoom threshold for the airport name label.
 */
export function getAirportLabelMinZoom(airportClass?: AirportClass, unlocked = true): number {
  const baseZoom = airportClass
    ? AIRPORT_CLASS_LABEL_ZOOM[airportClass]
    : DEFAULT_AIRPORT_LABEL_ZOOM;
  return unlocked ? baseZoom : baseZoom + LOCKED_AIRPORT_LABEL_ZOOM_OFFSET;
}

/**
 * Decides whether an airport name is visible at the current zoom.
 *
 * @param airport - Airport being labeled.
 * @param zoom - Current map zoom.
 * @returns True when the airport name should be shown.
 */
export function shouldShowAirportLabel(
  airport: Pick<MapAirport, "airportClass" | "unlocked">,
  zoom: number
): boolean {
  return zoom >= getAirportLabelMinZoom(airport.airportClass, airport.unlocked);
}

/**
 * Returns the short display code for an airport.
 *
 * @param airport - Airport with optional IATA code.
 * @returns IATA code when present, otherwise ICAO code.
 */
export function getAirportCode(airport: Pick<MapAirport, "iata" | "icao">): string {
  return airport.iata && airport.iata.length > 0 ? airport.iata : airport.icao;
}

const hasFiniteCoordinates = (point: LonLat): boolean =>
  Number.isFinite(point.latitude) && Number.isFinite(point.longitude);

/**
 * Resolves the map center for an airport with valid coordinates.
 *
 * @param airports - Airports available to the map.
 * @param airportId - Airport to center on.
 * @returns Coordinate usable as a MapLibre center, or null when unavailable.
 */
export function getAirportMapCenter(
  airports: readonly Pick<MapAirport, "id" | "latitude" | "longitude">[],
  airportId: string
): LonLat | null {
  const airport = airports.find((candidate) => candidate.id === airportId);
  if (!airport) return null;
  const center: LonLat = { longitude: airport.longitude, latitude: airport.latitude };
  return hasFiniteCoordinates(center) ? center : null;
}

/**
 * Converts airports and home state into a typed GeoJSON FeatureCollection.
 *
 * @param airports - Airports to draw.
 * @param homeAirportId - Airport treated as the airline home base.
 * @returns Point features with styling properties for MapLibre.
 */
export function toAirportFeatureCollection(
  airports: readonly MapAirport[],
  homeAirportId: AirportId
): AirportFeatureCollection {
  const features: Feature<Point, AirportFeatureProperties>[] = [];

  for (const airport of airports) {
    if (!hasFiniteCoordinates(airport)) {
      continue;
    }
    features.push({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [airport.longitude, airport.latitude]
      },
      properties: {
        entityKind: "airport",
        id: airport.id,
        icao: airport.icao,
        iata: airport.iata ?? "",
        name: airport.name,
        city: airport.city,
        airportClass: airport.airportClass ?? "unclassified",
        unlocked: airport.unlocked,
        isHome: airport.id === homeAirportId,
        radius: getAirportRadius(airport.airportClass)
      }
    });
  }

  return { type: "FeatureCollection", features };
}

/**
 * Converts routes into great-circle LineString features using airport coordinates.
 *
 * Routes whose endpoints are missing or have invalid coordinates are skipped.
 *
 * @param routes - Routes to draw.
 * @param airports - Airport lookup records.
 * @returns LineString features for MapLibre.
 */
export function toRouteFeatureCollection(
  routes: readonly MapRoute[],
  airports: readonly MapAirport[]
): RouteFeatureCollection {
  const airportsById = new Map(airports.map((airport) => [airport.id, airport]));
  const features: Feature<LineString, RouteFeatureProperties>[] = [];

  for (const route of routes) {
    const origin = airportsById.get(route.originAirportId);
    const destination = airportsById.get(route.destinationAirportId);
    if (!origin || !destination) {
      continue;
    }
    if (!hasFiniteCoordinates(origin) || !hasFiniteCoordinates(destination)) {
      continue;
    }
    features.push({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: buildGreatCircleCoordinates(origin, destination)
      },
      properties: {
        entityKind: "route",
        id: route.id,
        originAirportId: route.originAirportId,
        destinationAirportId: route.destinationAirportId,
        originCode: getAirportCode(origin),
        destinationCode: getAirportCode(destination)
      }
    });
  }

  return { type: "FeatureCollection", features };
}

const EMPTY_AIRPORTS: AirportFeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_ROUTES: RouteFeatureCollection = { type: "FeatureCollection", features: [] };

/**
 * Builds the fully offline MapLibre style for the Ops Map.
 *
 * The style has no glyphs, sprites, or remote tile sources. Natural Earth layers read from
 * bundled local GeoJSON URLs, and airport labels are rendered as DOM markers instead of
 * symbol layers.
 *
 * @param assetUrls - Local URLs for bundled Natural Earth GeoJSON files.
 * @returns Complete MapLibre style specification.
 */
export function buildMapStyle(assetUrls: NaturalEarthAssetUrls): StyleSpecification {
  const layers: LayerSpecification[] = [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#04101a" }
    },
    {
      id: "land",
      type: "fill",
      source: "base-land",
      paint: {
        "fill-color": "#10283a",
        "fill-opacity": 1,
        "fill-outline-color": "#2d5268"
      }
    },
    {
      id: "land-outline",
      type: "line",
      source: "base-land",
      paint: {
        "line-color": "#3a647d",
        "line-width": 0.75,
        "line-opacity": 0.55
      }
    },
    {
      id: "lakes",
      type: "fill",
      source: "base-lakes",
      paint: {
        "fill-color": "#04101a",
        "fill-opacity": 1,
        "fill-outline-color": "#3b6a84"
      }
    },
    {
      id: "rivers",
      type: "line",
      source: "base-rivers",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#2f6480",
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.35, 8, 1.5],
        "line-opacity": 0.8
      }
    },
    {
      id: "state-borders",
      type: "line",
      source: "base-state-borders",
      layout: { "line-join": "round" },
      paint: {
        "line-color": "#37617a",
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.5, 8, 1.3],
        "line-opacity": 0.9
      }
    },
    {
      id: "country-borders",
      type: "line",
      source: "base-country-borders",
      layout: { "line-join": "round" },
      paint: {
        "line-color": "#6ea7c4",
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.9, 8, 2],
        "line-opacity": 0.85
      }
    },
    {
      id: "route-glow",
      type: "line",
      source: "routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#39c4ff",
        "line-width": ["interpolate", ["linear"], ["zoom"], 4, 8, 8, 14],
        "line-opacity": 0.18,
        "line-blur": 3
      }
    },
    {
      id: "route-line",
      type: "line",
      source: "routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#7fe8ff",
        "line-width": ["interpolate", ["linear"], ["zoom"], 4, 2, 8, 3.4],
        "line-opacity": 0.95
      }
    },
    {
      id: "route-hit",
      type: "line",
      source: "routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#7fe8ff",
        "line-width": 18,
        "line-opacity": 0
      }
    },
    {
      id: "airport-locked",
      type: "circle",
      source: "airports",
      filter: ["==", ["get", "unlocked"], false],
      paint: {
        "circle-radius": ["*", ["get", "radius"], 0.85],
        "circle-color": "#0a1a26",
        "circle-opacity": 0.55,
        "circle-stroke-color": "#6b8fa6",
        "circle-stroke-width": 1.1,
        "circle-stroke-opacity": 0.65
      }
    },
    {
      id: "airport-unlocked",
      type: "circle",
      source: "airports",
      filter: ["==", ["get", "unlocked"], true],
      paint: {
        "circle-radius": ["get", "radius"],
        "circle-color": [
          "match",
          ["get", "airportClass"],
          "airstrip",
          "#81b6cf",
          "community",
          "#8bcbe6",
          "regional",
          "#9ee3ff",
          "commercial",
          "#b4edff",
          "major",
          "#d2f7ff",
          "global-gateway",
          "#effdff",
          "#9ee3ff"
        ],
        "circle-opacity": 1,
        "circle-stroke-color": "#04111b",
        "circle-stroke-width": 1.6
      }
    },
    {
      id: "airport-home-ring",
      type: "circle",
      source: "airports",
      filter: ["all", ["==", ["get", "isHome"], true], ["==", ["get", "unlocked"], true]],
      paint: {
        "circle-radius": ["+", ["get", "radius"], 4.5],
        "circle-color": "#000000",
        "circle-opacity": 0,
        "circle-stroke-color": "#c8f8ff",
        "circle-stroke-width": 1.5,
        "circle-stroke-opacity": 0.9
      }
    },
    {
      id: "airport-hit",
      type: "circle",
      source: "airports",
      paint: {
        "circle-radius": ["+", ["get", "radius"], 6],
        "circle-color": "#000000",
        "circle-opacity": 0,
        "circle-stroke-width": 0
      }
    }
  ];

  return {
    version: 8,
    name: "Offline Ops Map",
    sources: {
      "base-land": { type: "geojson", data: assetUrls.land },
      "base-lakes": { type: "geojson", data: assetUrls.lakes },
      "base-rivers": { type: "geojson", data: assetUrls.rivers },
      "base-country-borders": { type: "geojson", data: assetUrls.countryBorders },
      "base-state-borders": { type: "geojson", data: assetUrls.stateBorders },
      airports: { type: "geojson", data: EMPTY_AIRPORTS },
      routes: { type: "geojson", data: EMPTY_ROUTES }
    },
    layers
  };
}
