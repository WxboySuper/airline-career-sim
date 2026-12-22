import {
  mapStarterHomeAirportId,
  mapStarterLockedAirports,
  mapStarterRawAirports,
  mapStarterRoute
} from "@airline-career-sim/game-data/map-starter";
import { airportIdSchema } from "@airline-career-sim/shared";
import type { AirportId, RawAirportEntry } from "@airline-career-sim/shared";

import type { MapAirport, MapRoute } from "./types";

/** Typed map props derived for the starter game state. */
export interface StarterMapState {
  airports: MapAirport[];
  routes: MapRoute[];
  homeAirportId: AirportId;
}

const airportIdForIcao = (icao: string): AirportId =>
  airportIdSchema.parse(`airport:${icao.toLowerCase()}`);

const optionalText = (value: string | undefined): string | undefined =>
  value && value.length > 0 ? value : undefined;

/**
 * Builds a map airport from a raw airport record.
 *
 * @param raw - Validated raw airport record.
 * @param options - Unlock state and optional curated airport class.
 * @returns Map airport props.
 */
export function toMapAirportFromRaw(
  raw: RawAirportEntry,
  options: { unlocked: boolean; airportClass?: MapAirport["airportClass"] }
): MapAirport {
  return {
    id: airportIdForIcao(raw.icao),
    icao: raw.icao,
    iata: optionalText(raw.iata),
    name: raw.name,
    city: raw.city,
    state: raw.state,
    country: raw.country,
    latitude: raw.latitude,
    longitude: raw.longitude,
    airportClass: options.airportClass,
    unlocked: options.unlocked
  };
}

/**
 * Builds the starter map state: home ORD, route ORD-MKE, and locked known airports.
 *
 * Coordinates for ORD and MKE come from generated data in `@airline-career-sim/game-data`
 * derived from `data/airports.json`. Known locked airports come from the existing curated
 * starter data.
 *
 * @returns Typed airports, routes, and home airport ID for the map.
 */
export function buildStarterMapState(): StarterMapState {
  const unlockedAirports = Object.values(mapStarterRawAirports).map((raw) =>
    toMapAirportFromRaw(raw, { unlocked: true })
  );
  const lockedAirports = mapStarterLockedAirports.map((record) =>
    toMapAirportFromRaw(record, {
      unlocked: false,
      airportClass: record.airportClass
    })
  );
  return {
    airports: [...unlockedAirports, ...lockedAirports],
    routes: [
      {
        id: mapStarterRoute.id,
        originAirportId: mapStarterRoute.originAirportId,
        destinationAirportId: mapStarterRoute.destinationAirportId
      }
    ],
    homeAirportId: mapStarterHomeAirportId
  };
}

/** Starter map props for the current placeholder game client. */
export const starterMapState: StarterMapState = buildStarterMapState();
