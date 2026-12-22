import "maplibre-gl/dist/maplibre-gl.css";

import type { AircraftInstanceId, AirlineLivery, AirportId } from "@airline-career-sim/shared";
import { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl";
import type { MapLayerMouseEvent, Subscription } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";

import { AircraftArt } from "../art/AircraftArt";
import { AirportMarker } from "../art/AirportMarker";
import { resolveLivery } from "../identity/livery";
import { describeAirportMarker, shouldShowAirportFullName } from "./airportMarkers";
import { naturalEarthAssetUrls } from "./assets";
import {
  buildMapStyle,
  DEFAULT_MAP_CENTER,
  DEFAULT_MAP_ZOOM,
  getAirportCode,
  getAirportMapCenter,
  HOME_MAP_ZOOM,
  MAP_SELECTION_LAYER_IDS,
  shouldShowAirportLabel,
  toAirportFeatureCollection,
  toRouteFeatureCollection
} from "./mapData";
import { configureMaplibreWorker } from "./maplibreWorker";
import { resolveMapSelection } from "./selection";
import type { MapAircraft, MapAirport, MapViewProps } from "./types";

interface AirportMarkerEntry {
  marker: Marker;
  wrapper: HTMLDivElement;
  symbolButton: HTMLButtonElement;
  labelButton: HTMLButtonElement;
  codeElement: HTMLSpanElement;
  nameElement: HTMLSpanElement;
  root: Root;
  airportId: AirportId;
}

interface AircraftMarkerEntry {
  marker: Marker;
  element: HTMLButtonElement;
  root: Root;
  aircraftId: AircraftInstanceId;
}

const PARKED_AIRCRAFT_OFFSET: [number, number] = [22, -22];

const createAirportEntry = (
  airport: MapAirport,
  homeAirportId: AirportId,
  livery: AirlineLivery | undefined,
  selected: boolean,
  onClick: () => void
): Omit<AirportMarkerEntry, "marker"> => {
  const wrapper = document.createElement("div");
  wrapper.className = "ops-map__airport";

  const symbolButton = document.createElement("button");
  symbolButton.type = "button";
  symbolButton.className = "ops-map__marker";
  symbolButton.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });

  const labelButton = document.createElement("button");
  labelButton.type = "button";
  labelButton.className = "ops-map__label";
  labelButton.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  const codeElement = document.createElement("span");
  codeElement.className = "ops-map__label-code";
  const nameElement = document.createElement("span");
  nameElement.className = "ops-map__label-name";
  labelButton.append(codeElement, nameElement);

  wrapper.append(symbolButton, labelButton);

  const root = createRoot(symbolButton);
  root.render(
    <AirportMarker
      airportClass={airport.airportClass}
      unlocked={airport.unlocked}
      isHome={airport.id === homeAirportId}
      livery={livery}
      selected={selected}
    />
  );
  return {
    wrapper,
    symbolButton,
    labelButton,
    codeElement,
    nameElement,
    root,
    airportId: airport.id
  };
};

const createAircraftEntry = (
  aircraft: MapAircraft,
  onClick: () => void
): Omit<AircraftMarkerEntry, "marker"> => {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "ops-map__aircraft";
  element.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick();
  });
  const root = createRoot(element);
  root.render(<AircraftGlyph aircraft={aircraft} />);
  return { element, root, aircraftId: aircraft.id };
};

function AircraftGlyph({ aircraft }: { aircraft: MapAircraft }) {
  const label =
    aircraft.status === "airborne"
      ? `${aircraft.registration} airborne ${aircraft.originCode ?? ""} to ${aircraft.destinationCode ?? ""}`
      : `${aircraft.registration} parked`;
  return (
    <span
      className="ops-map__aircraft-glyph"
      style={{ transform: `rotate(${aircraft.headingDegrees}deg)` }}
    >
      <AircraftArt
        aircraftTypeId={aircraft.aircraftTypeId}
        variant="top"
        livery={aircraft.livery}
        className="ops-map__aircraft-art"
        title={label}
      />
    </span>
  );
}

/**
 * Full-screen offline MapLibre map with original airport markers, livery route lines,
 * live aircraft positions, and compact DOM labels.
 *
 * @param props - Airports, routes, home airport, aircraft, livery, and selection callbacks.
 * @returns Map shell with the MapLibre canvas and DOM markers.
 */
export function OpsMap({
  airports,
  routes,
  homeAirportId,
  aircraft = [],
  livery,
  selectedAirportId,
  onSelect,
  onSelectAircraft
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const latestProps = useRef<MapViewProps>({
    airports,
    routes,
    homeAirportId,
    aircraft,
    livery,
    selectedAirportId,
    onSelect,
    onSelectAircraft
  });
  const syncRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    latestProps.current = {
      airports,
      routes,
      homeAirportId,
      aircraft,
      livery,
      selectedAirportId,
      onSelect,
      onSelectAircraft
    };
    syncRef.current?.();
  }, [
    airports,
    routes,
    homeAirportId,
    aircraft,
    livery,
    selectedAirportId,
    onSelect,
    onSelectAircraft
  ]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    configureMaplibreWorker();
    const initial = latestProps.current;
    const resolvedLivery = resolveLivery(initial.livery);
    const homeCenter = getAirportMapCenter(initial.airports, initial.homeAirportId);
    const map = new MapLibreMap({
      container,
      style: buildMapStyle(naturalEarthAssetUrls, { liveryColor: resolvedLivery.color }),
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

    const airportMarkers = new Map<AirportId, AirportMarkerEntry>();
    const aircraftMarkers = new Map<AircraftInstanceId, AircraftMarkerEntry>();
    const subscriptions: Subscription[] = [];

    const selectAirport = (airportId: AirportId) => {
      const current = latestProps.current;
      const selection = resolveMapSelection(
        { entityKind: "airport", id: airportId },
        current.airports,
        current.routes
      );
      if (selection) {
        current.onSelect?.(selection);
      }
    };

    const updateLabelVisibility = () => {
      const zoom = map.getZoom();
      const current = latestProps.current;
      for (const airport of current.airports) {
        const entry = airportMarkers.get(airport.id);
        if (!entry) continue;
        const visible = shouldShowAirportLabel(airport, zoom);
        entry.labelButton.style.display = visible ? "" : "none";
        entry.labelButton.tabIndex = visible ? 0 : -1;
        entry.labelButton.setAttribute("aria-hidden", visible ? "false" : "true");
        const selected = current.selectedAirportId === airport.id;
        entry.labelButton.dataset.showName = String(shouldShowAirportFullName(zoom, selected));
        entry.wrapper.dataset.selected = String(selected);
        entry.symbolButton.dataset.selected = String(selected);
        entry.labelButton.dataset.selected = String(selected);
      }
    };

    const syncMarkers = () => {
      const current = latestProps.current;
      const currentAirports = current.airports;
      const currentHomeId = current.homeAirportId;
      const airportIds = new Set(currentAirports.map((airport) => airport.id));

      for (const [airportId, entry] of airportMarkers) {
        if (!airportIds.has(airportId)) {
          entry.root.unmount();
          entry.marker.remove();
          airportMarkers.delete(airportId);
        }
      }

      for (const airport of currentAirports) {
        const selected = current.selectedAirportId === airport.id;
        let entry = airportMarkers.get(airport.id);
        if (!entry) {
          const created = createAirportEntry(airport, currentHomeId, current.livery, selected, () =>
            selectAirport(airport.id)
          );
          const marker = new Marker({ element: created.wrapper, anchor: "center" })
            .setLngLat([airport.longitude, airport.latitude])
            .addTo(map);
          entry = { ...created, marker };
          airportMarkers.set(airport.id, entry);
        }

        entry.root.render(
          <AirportMarker
            airportClass={airport.airportClass}
            unlocked={airport.unlocked}
            isHome={airport.id === currentHomeId}
            livery={current.livery}
            selected={selected}
          />
        );
        const code = getAirportCode(airport);
        entry.codeElement.textContent = code;
        entry.nameElement.textContent = airport.name;
        const markerSize = describeAirportMarker({
          airportClass: airport.airportClass,
          unlocked: airport.unlocked,
          isHome: airport.id === currentHomeId
        }).size;
        entry.wrapper.style.setProperty("--marker-offset", `${markerSize / 2 + 7}px`);
        entry.wrapper.dataset.unlocked = String(airport.unlocked);
        entry.wrapper.dataset.home = String(airport.id === currentHomeId);
        entry.labelButton.dataset.unlocked = String(airport.unlocked);
        entry.labelButton.dataset.home = String(airport.id === currentHomeId);
        entry.symbolButton.dataset.unlocked = String(airport.unlocked);
        entry.symbolButton.dataset.home = String(airport.id === currentHomeId);
        const stateText =
          airport.id === currentHomeId ? "home base" : airport.unlocked ? "unlocked" : "locked";
        entry.symbolButton.setAttribute("aria-label", `${code} ${airport.name}, ${stateText}`);
        entry.labelButton.setAttribute("aria-label", `${code} ${airport.name}`);
      }

      updateLabelVisibility();
    };

    const syncAircraft = () => {
      const current = latestProps.current;
      const currentAircraft = current.aircraft ?? [];
      const aircraftIds = new Set(currentAircraft.map((item) => item.id));

      for (const [aircraftId, entry] of aircraftMarkers) {
        if (!aircraftIds.has(aircraftId)) {
          entry.root.unmount();
          entry.marker.remove();
          aircraftMarkers.delete(aircraftId);
        }
      }

      for (const item of currentAircraft) {
        let entry = aircraftMarkers.get(item.id);
        if (!entry) {
          const created = createAircraftEntry(item, () => {
            latestProps.current.onSelectAircraft?.(item.id);
          });
          const marker = new Marker({ element: created.element, anchor: "center" })
            .setLngLat([item.longitude, item.latitude])
            .setOffset(item.status === "parked" ? PARKED_AIRCRAFT_OFFSET : [0, 0])
            .addTo(map);
          entry = { ...created, marker };
          aircraftMarkers.set(item.id, entry);
        }
        entry.marker
          .setLngLat([item.longitude, item.latitude])
          .setOffset(item.status === "parked" ? PARKED_AIRCRAFT_OFFSET : [0, 0]);
        entry.element.dataset.status = item.status;
        entry.element.dataset.aircraftId = item.id;
        entry.element.setAttribute(
          "aria-label",
          item.status === "airborne"
            ? `${item.registration} airborne from ${item.originCode ?? "origin"} to ${item.destinationCode ?? "destination"}`
            : `${item.registration} parked`
        );
        entry.root.render(<AircraftGlyph aircraft={item} />);
      }
    };

    const syncSources = () => {
      if (!map.isStyleLoaded()) {
        return;
      }
      const current = latestProps.current;
      const resolved = resolveLivery(current.livery);
      map.setPaintProperty("route-line", "line-color", resolved.color);
      map.setPaintProperty("route-hit", "line-color", resolved.color);
      const airportSource = map.getSource("airports");
      if (airportSource instanceof GeoJSONSource) {
        void airportSource.setData(
          toAirportFeatureCollection(current.airports, current.homeAirportId)
        );
      }
      const routeSource = map.getSource("routes");
      if (routeSource instanceof GeoJSONSource) {
        void routeSource.setData(
          toRouteFeatureCollection(current.routes, current.airports, resolved.color)
        );
      }
      syncMarkers();
      syncAircraft();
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
      for (const entry of airportMarkers.values()) {
        entry.root.unmount();
        entry.marker.remove();
      }
      for (const entry of aircraftMarkers.values()) {
        entry.root.unmount();
        entry.marker.remove();
      }
      airportMarkers.clear();
      aircraftMarkers.clear();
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
