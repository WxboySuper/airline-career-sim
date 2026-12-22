import type { AirlineLivery, CuratedAirport, SaveGame } from "@airline-career-sim/shared";

import { deriveMapAircraftFleet } from "./aircraftState";
import type { MapAircraft, MapAirport, MapRoute } from "./types";

/** Map props derived from live save state. */
export interface SaveMapState {
  airports: MapAirport[];
  routes: MapRoute[];
  homeAirportId: SaveGame["airline"]["homeAirportId"];
  aircraft: MapAircraft[];
  livery?: AirlineLivery;
}

const optionalText = (value: string | undefined): string | undefined =>
  value && value.length > 0 ? value : undefined;

/**
 * Converts one curated airport from a save into the map's airport shape.
 *
 * @param save - Save supplying the unlocked airport IDs.
 * @param airport - Curated airport record from the save.
 * @returns Map airport with unlock status derived from the save.
 */
export function toMapAirportFromSave(save: SaveGame, airport: CuratedAirport): MapAirport {
  return {
    id: airport.id,
    icao: airport.icao,
    iata: optionalText(airport.iata),
    name: airport.name,
    city: airport.city,
    state: airport.state,
    country: airport.country,
    latitude: airport.latitude,
    longitude: airport.longitude,
    airportClass: airport.airportClass,
    unlocked: save.unlockedAirportIds.includes(airport.id)
  };
}

/**
 * Builds Ops Map airports and routes from a save's real airport, route, and unlock records.
 *
 * @param save - Save state to derive map props from.
 * @returns Airports, routes, and home airport ID for the map.
 */
export function mapStateFromSave(save: SaveGame): SaveMapState {
  return {
    airports: save.airports.map((airport) => toMapAirportFromSave(save, airport)),
    routes: save.routes.map((route) => ({
      id: route.id,
      originAirportId: route.originAirportId,
      destinationAirportId: route.destinationAirportId
    })),
    homeAirportId: save.airline.homeAirportId,
    aircraft: deriveMapAircraftFleet(save),
    livery: save.airline.livery
  };
}
