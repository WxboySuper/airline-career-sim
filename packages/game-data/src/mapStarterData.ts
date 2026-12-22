import type { AirportId, RouteId } from "@airline-career-sim/shared";

import { generatedMapStarterRawAirports } from "./generated/mapStarterAirports";
import { reviewedSaveAirports } from "./reviewedAirportCatalog";

/**
 * Raw airport records for the starter Ops Map, generated from `data/airports.json`.
 *
 * Do not hand-edit these values. Regenerate them with
 * `pnpm --filter @airline-career-sim/game-data generate:map-starter`.
 */
export const mapStarterRawAirports = generatedMapStarterRawAirports;

/**
 * Every reviewed airport that is not already on the starter map, as known and locked.
 *
 * The starter map shows these as known, locked airports until live game state drives unlock status.
 * The home and destination airports above are left out so each airport appears once.
 */
export const mapStarterLockedAirports = reviewedSaveAirports.filter(
  (airport) => !(airport.icao in mapStarterRawAirports)
);

/** Branded ID for the starter home airport (Chicago O'Hare). */
export const mapStarterHomeAirportId = "airport:kord" as AirportId;

/** Branded ID for the starter route's destination airport (Milwaukee Mitchell). */
export const mapStarterDestinationAirportId = "airport:kmke" as AirportId;

/**
 * Minimal starter route connecting the home airport to Milwaukee.
 *
 * Only identity and endpoints are defined here. Map geometry is derived from the airport
 * coordinates, and simulation fields remain owned by the core game state.
 */
export const mapStarterRoute = {
  id: "route:kord-kmke" as RouteId,
  originAirportId: mapStarterHomeAirportId,
  destinationAirportId: mapStarterDestinationAirportId
} as const satisfies {
  id: RouteId;
  originAirportId: AirportId;
  destinationAirportId: AirportId;
};
