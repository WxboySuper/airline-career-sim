import "maplibre-gl/dist/maplibre-gl.css";

import type { AirportId } from "@airline-career-sim/shared";
import { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import type { MapLayerMouseEvent, Subscription } from "maplibre-gl";
import { useEffect, useRef } from "react";

import { naturalEarthAssetUrls } from "./assets";
import {
  buildMapStyle,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  getAirportCode,
  getAirportMapCenter,
  getAirportRadius,
  HOME_MAP_ZOOM,
  MAP_SELECTION_LAYER_IDS,
  shouldShowAirportLabel,
  toAirportFeatureCollection,
  toRouteFeatureCollection
} from "./mapData";
import { configureMaplibreWorker } from "./maplibreWorker";
import { resolveMapSelection } from "./selection";
import type { MapViewProps } from "./types";

interface MarkerEntry {
  marker: Marker;
  element: HTMLButtonElement;
  codeElement: HTMLSpanElement;
  nameElement: HTMLSpanElement;
}

interface LabelElements {
  element: HTMLButtonElement;
  codeElement: HTMLSpanElement;
  nameElement: HTMLSpanElement;
}

const createLabelElements = (): LabelElements => {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "ops-map__label";

  const codeElement = document.createElement("span");
  codeElement.className = "ops-map__label-code";
  const nameElement = document.createElement("span");
  nameElement.className = "ops-map__label-name";

  element.append(codeElement, nameElement);
  return { element, codeElement, nameElement };
};

/**
 * Full-screen offline MapLibre map with game airports, great-circle routes, and DOM labels.
 *
 * @param props - Airports, routes, home airport, and selection callback.
 * @returns Map shell with the MapLibre canvas and DOM label markers.
 */
export function OpsMap({ airports, routes, homeAirportId, onSelect }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const latestProps = useRef<MapViewProps>({ airports, routes, homeAirportId, onSelect });
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    latestProps.current = { airports, routes, homeAirportId, onSelect };
    syncRef.current?.();
  }, [airports, routes, homeAirportId, onSelect]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    configureMaplibreWorker();
    const initial = latestProps.current;
    const homeCenter = getAirportMapCenter(initial.airports, initial.homeAirportId);
    const map = new MapLibreMap({
      container,
      style: buildMapStyle(naturalEarthAssetUrls),
      center: homeCenter
        ? [homeCenter.longitude, homeCenter.latitude]
        : [DEFAULT_MAP_CENTER.longitude, DEFAULT_MAP_CENTER.latitude],
      zoom: homeCenter ? HOME_MAP_ZOOM : DEFAULT_MAP_ZOOM,
      minZoom: 2.5,
      maxZoom: 10,
      attributionControl: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false
    });

    const markers = new Map<AirportId, MarkerEntry>();
    const subscriptions: Subscription[] = [];

    const updateLabelVisibility = () => {
      const zoom = map.getZoom();
      const currentAirports = latestProps.current.airports;
      for (const airport of currentAirports) {
        const entry = markers.get(airport.id);
        if (!entry) {
          continue;
        }
        const visible = shouldShowAirportLabel(airport, zoom);
        entry.element.style.display = visible ? "" : "none";
        entry.element.tabIndex = visible ? 0 : -1;
        entry.element.setAttribute("aria-hidden", visible ? "false" : "true");
      }
    };

    const syncMarkers = () => {
      const { airports: currentAirports, homeAirportId: currentHomeId } = latestProps.current;
      const airportIds = new Set(currentAirports.map((airport) => airport.id));

      for (const [airportId, entry] of markers) {
        if (!airportIds.has(airportId)) {
          entry.marker.remove();
          markers.delete(airportId);
        }
      }

      for (const airport of currentAirports) {
        let entry = markers.get(airport.id);
        if (!entry) {
          const label = createLabelElements();
          label.element.addEventListener("click", (event) => {
            event.stopPropagation();
            const current = latestProps.current;
            const selection = resolveMapSelection(
              { entityKind: "airport", id: airport.id },
              current.airports,
              current.routes
            );
            if (selection) {
              current.onSelect?.(selection);
            }
          });
          const marker = new Marker({
            element: label.element,
            anchor: "left",
            offset: [getAirportRadius(airport.airportClass) + 6, 0]
          })
            .setLngLat([airport.longitude, airport.latitude])
            .addTo(map);
          entry = {
            marker,
            element: label.element,
            codeElement: label.codeElement,
            nameElement: label.nameElement
          };
          markers.set(airport.id, entry);
        }

        entry.codeElement.textContent = getAirportCode(airport);
        entry.nameElement.textContent = airport.name;
        entry.element.dataset.unlocked = String(airport.unlocked);
        entry.element.dataset.home = String(airport.id === currentHomeId);
        entry.element.setAttribute("aria-label", `${getAirportCode(airport)} ${airport.name}`);
        entry.marker.setOffset([getAirportRadius(airport.airportClass) + 6, 0]);
      }

      updateLabelVisibility();
    };

    const syncSources = () => {
      if (!map.isStyleLoaded()) {
        return;
      }
      const {
        airports: currentAirports,
        routes: currentRoutes,
        homeAirportId: currentHomeId
      } = latestProps.current;
      const airportSource = map.getSource("airports");
      if (airportSource instanceof GeoJSONSource) {
        void airportSource.setData(toAirportFeatureCollection(currentAirports, currentHomeId));
      }
      const routeSource = map.getSource("routes");
      if (routeSource instanceof GeoJSONSource) {
        void routeSource.setData(toRouteFeatureCollection(currentRoutes, currentAirports));
      }
      syncMarkers();
    };

    syncRef.current = syncSources;

    subscriptions.push(
      map.on("load", () => {
        syncSources();
      })
    );

    const handleMapClick = (event: MapLayerMouseEvent) => {
      const features = event.features ?? [];
      for (const feature of features) {
        const current = latestProps.current;
        const selection = resolveMapSelection(feature.properties, current.airports, current.routes);
        if (selection) {
          current.onSelect?.(selection);
          return;
        }
      }
    };

    const selectionLayerIds = [...MAP_SELECTION_LAYER_IDS];
    subscriptions.push(map.on("click", selectionLayerIds, handleMapClick));
    subscriptions.push(
      map.on("mouseenter", selectionLayerIds, () => {
        map.getCanvas().style.cursor = "pointer";
      })
    );
    subscriptions.push(
      map.on("mouseleave", selectionLayerIds, () => {
        map.getCanvas().style.cursor = "";
      })
    );
    subscriptions.push(
      map.on("zoom", () => {
        updateLabelVisibility();
      })
    );

    return () => {
      syncRef.current = null;
      for (const subscription of subscriptions) {
        subscription.unsubscribe();
      }
      for (const entry of markers.values()) {
        entry.marker.remove();
      }
      markers.clear();
      map.remove();
    };
  }, []);

  return (
    <div className="ops-map-shell">
      <div ref={containerRef} className="ops-map" role="application" aria-label="Operations map" />
      <p className="ops-map__credit">Natural Earth (public domain)</p>
    </div>
  );
}
