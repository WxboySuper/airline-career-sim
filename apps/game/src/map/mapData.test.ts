import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { airportIdSchema, routeIdSchema } from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import {
  AIRPORT_CLASS_LABEL_ZOOM,
  AIRPORT_CLASS_RADIUS,
  DEFAULT_AIRPORT_LABEL_ZOOM,
  DEFAULT_AIRPORT_RADIUS,
  getAirportCode,
  getAirportLabelMinZoom,
  getAirportMapCenter,
  getAirportRadius,
  MAP_SELECTION_LAYER_IDS,
  shouldShowAirportLabel,
  toAirportFeatureCollection,
  toRouteFeatureCollection,
  buildMapStyle
} from "./mapData";
import type { NaturalEarthAssetUrls } from "./mapData";
import type { MapAirport, MapRoute } from "./types";

const assetUrls: NaturalEarthAssetUrls = {
  land: "/assets/land.geojson",
  lakes: "/assets/lakes.geojson",
  rivers: "/assets/rivers.geojson",
  countryBorders: "/assets/countries.geojson",
  stateBorders: "/assets/states.geojson"
};

const ord: MapAirport = {
  id: airportIdSchema.parse("airport:kord"),
  icao: "KORD",
  iata: "ORD",
  name: "Chicago O'Hare International Airport",
  city: "Chicago",
  state: "Illinois",
  country: "US",
  latitude: 41.97859955,
  longitude: -87.90480042,
  unlocked: true
};

const mke: MapAirport = {
  id: airportIdSchema.parse("airport:kmke"),
  icao: "KMKE",
  iata: "MKE",
  name: "General Mitchell International Airport",
  city: "Milwaukee",
  state: "Wisconsin",
  country: "US",
  latitude: 42.9472007751,
  longitude: -87.8965988159,
  airportClass: "regional",
  unlocked: true
};

const kalo: MapAirport = {
  id: airportIdSchema.parse("airport:kalo"),
  icao: "KALO",
  iata: "ALO",
  name: "Waterloo Regional Airport",
  city: "Waterloo",
  state: "IA",
  country: "United States",
  latitude: 42.5571,
  longitude: -92.4003,
  airportClass: "community",
  unlocked: false
};

const route: MapRoute = {
  id: routeIdSchema.parse("route:kord-kmke"),
  originAirportId: ord.id,
  destinationAirportId: mke.id
};

describe("airport sizing and label rules", () => {
  it("sizes airports by curated class and falls back for unclassified airports", () => {
    expect(getAirportRadius("airstrip")).toBe(AIRPORT_CLASS_RADIUS.airstrip);
    expect(getAirportRadius("community")).toBe(AIRPORT_CLASS_RADIUS.community);
    expect(getAirportRadius("regional")).toBe(AIRPORT_CLASS_RADIUS.regional);
    expect(getAirportRadius("commercial")).toBe(AIRPORT_CLASS_RADIUS.commercial);
    expect(getAirportRadius("major")).toBe(AIRPORT_CLASS_RADIUS.major);
    expect(getAirportRadius("global-gateway")).toBe(AIRPORT_CLASS_RADIUS["global-gateway"]);
    expect(getAirportRadius()).toBe(DEFAULT_AIRPORT_RADIUS);
    expect(getAirportRadius("major")).toBeGreaterThan(getAirportRadius("community"));
  });

  it("shows labels earlier for larger and unlocked airports", () => {
    expect(getAirportLabelMinZoom("major")).toBe(AIRPORT_CLASS_LABEL_ZOOM.major);
    expect(getAirportLabelMinZoom()).toBe(DEFAULT_AIRPORT_LABEL_ZOOM);
    expect(getAirportLabelMinZoom("community", true)).toBeLessThan(
      getAirportLabelMinZoom("community", false)
    );
    expect(shouldShowAirportLabel({ airportClass: "major", unlocked: true }, 4)).toBe(true);
    expect(shouldShowAirportLabel({ airportClass: "community", unlocked: true }, 5.5)).toBe(false);
    expect(shouldShowAirportLabel({ airportClass: "community", unlocked: false }, 6.5)).toBe(false);
    expect(shouldShowAirportLabel({ airportClass: "community", unlocked: false }, 7.5)).toBe(true);
  });

  it("uses IATA when present and falls back to ICAO", () => {
    expect(getAirportCode(ord)).toBe("ORD");
    expect(getAirportCode({ iata: "", icao: "KORD" })).toBe("KORD");
    expect(getAirportCode({ icao: "KMKE" })).toBe("KMKE");
  });

  it("resolves home map centers from valid airport coordinates", () => {
    expect(getAirportMapCenter([ord, mke], mke.id)).toEqual({
      longitude: mke.longitude,
      latitude: mke.latitude
    });
    expect(getAirportMapCenter([ord, mke], "airport:missing")).toBeNull();
    const invalid: MapAirport = { ...mke, latitude: Number.NaN };
    expect(getAirportMapCenter([invalid], mke.id)).toBeNull();
  });
});

describe("airport and route feature collections", () => {
  it("builds typed airport features with class, lock, and home properties", () => {
    const collection = toAirportFeatureCollection([ord, mke, kalo], ord.id);

    expect(collection.type).toBe("FeatureCollection");
    expect(collection.features).toHaveLength(3);
    const homeFeature = collection.features[0];
    const unlockedFeature = collection.features[1];
    const lockedFeature = collection.features[2];
    expect(homeFeature?.geometry).toEqual({
      type: "Point",
      coordinates: [ord.longitude, ord.latitude]
    });
    expect(homeFeature?.properties).toMatchObject({
      entityKind: "airport",
      id: "airport:kord",
      icao: "KORD",
      iata: "ORD",
      name: ord.name,
      airportClass: "unclassified",
      unlocked: true,
      isHome: true,
      radius: DEFAULT_AIRPORT_RADIUS
    });
    expect(unlockedFeature?.properties.isHome).toBe(false);
    expect(unlockedFeature?.properties.radius).toBe(AIRPORT_CLASS_RADIUS.regional);
    expect(lockedFeature?.properties).toMatchObject({
      unlocked: false,
      airportClass: "community",
      radius: AIRPORT_CLASS_RADIUS.community
    });
  });

  it("skips airports with invalid coordinates and omits missing IATA codes", () => {
    const noIata: MapAirport = { ...mke, iata: undefined };
    const invalid: MapAirport = { ...ord, latitude: Number.NaN };
    const collection = toAirportFeatureCollection([noIata, invalid], ord.id);

    expect(collection.features).toHaveLength(1);
    expect(collection.features[0]?.properties.iata).toBe("");
    expect(collection.features[0]?.properties.name).toBe(mke.name);
  });

  it("draws routes as great-circle LineStrings with endpoint codes and livery color", () => {
    const collection = toRouteFeatureCollection([route], [ord, mke], "#0F9F9A");

    expect(collection.features).toHaveLength(1);
    const feature = collection.features[0];
    expect(feature?.geometry.type).toBe("LineString");
    if (feature?.geometry.type !== "LineString") return;
    expect(feature.geometry.coordinates[0]).toEqual([ord.longitude, ord.latitude]);
    expect(feature.geometry.coordinates[feature.geometry.coordinates.length - 1]).toEqual([
      mke.longitude,
      mke.latitude
    ]);
    expect(feature.geometry.coordinates.length).toBeGreaterThan(2);
    expect(feature.properties).toMatchObject({
      entityKind: "route",
      id: "route:kord-kmke",
      originAirportId: "airport:kord",
      destinationAirportId: "airport:kmke",
      originCode: "ORD",
      destinationCode: "MKE",
      color: "#0F9F9A"
    });
  });

  it("skips routes with missing or invalid endpoints", () => {
    const missingOrigin: MapRoute = {
      ...route,
      id: routeIdSchema.parse("route:missing-kmke"),
      originAirportId: airportIdSchema.parse("airport:missing")
    };
    const missingDestination: MapRoute = {
      ...route,
      id: routeIdSchema.parse("route:kord-missing"),
      destinationAirportId: airportIdSchema.parse("airport:missing")
    };
    const invalidOrigin: MapAirport = { ...ord, longitude: Number.NaN };
    const invalidDestination: MapAirport = { ...mke, latitude: Number.POSITIVE_INFINITY };

    expect(
      toRouteFeatureCollection([missingOrigin, missingDestination], [ord, mke]).features
    ).toEqual([]);
    expect(toRouteFeatureCollection([route], [invalidOrigin, mke]).features).toEqual([]);
    expect(toRouteFeatureCollection([route], [ord, invalidDestination]).features).toEqual([]);
  });
});

describe("offline map style", () => {
  it("builds a valid MapLibre style with no errors", () => {
    const style = buildMapStyle(assetUrls);

    expect(validateStyleMin(style)).toEqual([]);
  });

  it("contains no remote resources, glyphs, sprites, or label symbol layers", () => {
    const style = buildMapStyle(assetUrls);
    const serialized = JSON.stringify(style);

    expect(style.version).toBe(8);
    expect(style.glyphs).toBeUndefined();
    expect(style.sprite).toBeUndefined();
    expect(serialized).not.toMatch(/https?:\/\//);
    expect(style.layers.some((layer) => layer.type === "symbol")).toBe(false);
    expect(style.layers.some((layer) => layer.type === "raster")).toBe(false);

    const sources = Object.values(style.sources ?? {});
    expect(sources.length).toBe(7);
    for (const source of sources) {
      expect(source.type).toBe("geojson");
    }
    expect(style.sources?.["base-land"]).toMatchObject({ data: assetUrls.land });
    expect(style.sources?.["base-lakes"]).toMatchObject({ data: assetUrls.lakes });
    expect(style.sources?.["base-rivers"]).toMatchObject({ data: assetUrls.rivers });
    expect(style.sources?.["base-country-borders"]).toMatchObject({
      data: assetUrls.countryBorders
    });
    expect(style.sources?.["base-state-borders"]).toMatchObject({ data: assetUrls.stateBorders });
  });

  it("uses a neutral graphite map with clearly different land and water tones", () => {
    const style = buildMapStyle(assetUrls);
    const layersById = new Map(style.layers.map((layer) => [layer.id, layer]));
    const background = layersById.get("background");
    const land = layersById.get("land");
    const lakes = layersById.get("lakes");
    const routeLine = layersById.get("route-line");

    expect(background?.type).toBe("background");
    expect(land?.type).toBe("fill");
    expect(lakes?.type).toBe("fill");
    if (background?.type !== "background" || land?.type !== "fill" || lakes?.type !== "fill") {
      return;
    }
    const waterColor = String(background.paint?.["background-color"]);
    const landColor = String(land.paint?.["fill-color"]);
    expect(landColor).not.toBe(waterColor);
    expect(String(lakes.paint?.["fill-color"])).toBe(waterColor);
    expect(routeLine?.type).toBe("line");
    if (routeLine?.type === "line") {
      expect(routeLine.paint?.["line-color"]).toBe("#3D6BFF");
    }

    const themed = buildMapStyle(assetUrls, { liveryColor: "#B24BC4" });
    const themedRoute = themed.layers.find((layer) => layer.id === "route-line");
    expect(themedRoute?.type).toBe("line");
    if (themedRoute?.type === "line") {
      expect(themedRoute.paint?.["line-color"]).toBe("#B24BC4");
    }
  });

  it("keeps only hit layers in the map canvas and exposes route hit areas", () => {
    const style = buildMapStyle(assetUrls);
    const layersById = new Map(style.layers.map((layer) => [layer.id, layer]));

    expect(layersById.has("airport-locked")).toBe(false);
    expect(layersById.has("airport-unlocked")).toBe(false);
    expect(layersById.has("route-glow")).toBe(false);
    expect(MAP_SELECTION_LAYER_IDS).toEqual(["airport-hit", "route-hit"]);
    for (const layerId of MAP_SELECTION_LAYER_IDS) {
      expect(layersById.has(layerId)).toBe(true);
    }
    expect(layersById.get("route-hit")?.type).toBe("line");
    const airportHit = layersById.get("airport-hit");
    expect(airportHit?.type).toBe("circle");
    if (airportHit?.type === "circle") {
      expect(airportHit.paint?.["circle-opacity"]).toBe(0);
    }
  });
});
