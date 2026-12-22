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
  color: string;
};

/** Default route color used before an airline livery is applied. */
export const DEFAULT_ROUTE_COLOR = "#3D6BFF";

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
 * @param routeColor - Livery color applied to drawn route lines.
 * @returns LineString features for MapLibre.
 */
export function toRouteFeatureCollection(
  routes: readonly MapRoute[],
  airports: readonly MapAirport[],
  routeColor: string = DEFAULT_ROUTE_COLOR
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
        destinationCode: getAirportCode(destination),
        color: routeColor
      }
    });
  }

  return { type: "FeatureCollection", features };
}

const EMPTY_AIRPORTS: AirportFeatureCollection = { type: "FeatureCollection", features: [] };
const EMPTY_ROUTES: RouteFeatureCollection = { type: "FeatureCollection", features: [] };

/** Options applied when building the offline map style. */
export interface MapStyleOptions {
  /** Airline livery color used for owned route lines. */
  liveryColor?: string;
}

const MAP_WATER = "#04101a";
const MAP_LAND = "#10283a";
const MAP_LAND_OUTLINE = "#2d5268";
const MAP_RIVER = "#2f6480";
const MAP_STATE_BORDER = "#37617a";
const MAP_COUNTRY_BORDER = "#6ea7c4";

/**
 * Builds the fully offline MapLibre style for the Ops Map.
 *
 * The style has no glyphs, sprites, or remote tile sources. Natural Earth layers read from
 * bundled local GeoJSON URLs, airport markers are original DOM SVGs, and route lines use the
 * airline livery color.
 *
 * @param assetUrls - Local URLs for bundled Natural Earth GeoJSON files.
 * @param options - Optional livery color for owned route lines.
 * @returns Complete MapLibre style specification.
 */
export function buildMapStyle(
  assetUrls: NaturalEarthAssetUrls,
  options: MapStyleOptions = {}
): StyleSpecification {
  const routeColor = options.liveryColor ?? DEFAULT_ROUTE_COLOR;
  const layers: LayerSpecification[] = [
    {
      id: "background",
      type: "background",
      paint: { "background-color": MAP_WATER }
    },
    {
      id: "land",
      type: "fill",
      source: "base-land",
      paint: {
        "fill-color": MAP_LAND,
        "fill-opacity": 1,
        "fill-outline-color": MAP_LAND_OUTLINE
      }
    },
    {
      id: "land-outline",
      type: "line",
      source: "base-land",
      paint: {
        "line-color": MAP_LAND_OUTLINE,
        "line-width": 0.8,
        "line-opacity": 0.7
      }
    },
    {
      id: "lakes",
      type: "fill",
      source: "base-lakes",
      paint: {
        "fill-color": MAP_WATER,
        "fill-opacity": 1,
        "fill-outline-color": MAP_LAND_OUTLINE
      }
    },
    {
      id: "rivers",
      type: "line",
      source: "base-rivers",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": MAP_RIVER,
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.4, 8, 1.6],
        "line-opacity": 0.85
      }
    },
    {
      id: "state-borders",
      type: "line",
      source: "base-state-borders",
      layout: { "line-join": "round" },
      paint: {
        "line-color": MAP_STATE_BORDER,
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.55, 8, 1.4],
        "line-opacity": 0.9
      }
    },
    {
      id: "country-borders",
      type: "line",
      source: "base-country-borders",
      layout: { "line-join": "round" },
      paint: {
        "line-color": MAP_COUNTRY_BORDER,
        "line-width": ["interpolate", ["linear"], ["zoom"], 3, 1, 8, 2.1],
        "line-opacity": 0.9
      }
    },
    {
      id: "route-casing",
      type: "line",
      source: "routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": "#0B1115",
        "line-width": ["interpolate", ["linear"], ["zoom"], 4, 6.5, 8, 9],
        "line-opacity": 0.9
      }
    },
    {
      id: "route-line",
      type: "line",
      source: "routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": routeColor,
        "line-width": ["interpolate", ["linear"], ["zoom"], 4, 2.6, 8, 4.2],
        "line-opacity": 1
      }
    },
    {
      id: "route-hit",
      type: "line",
      source: "routes",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": routeColor,
        "line-width": 18,
        "line-opacity": 0
      }
    },
    {
      id: "airport-hit",
      type: "circle",
      source: "airports",
      paint: {
        "circle-radius": ["+", ["get", "radius"], 7],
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
