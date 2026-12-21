import type { AirportId, RouteId } from "@airline-career-sim/shared";

import { generatedMapStarterRawAirports } from "./generated/mapStarterAirports";
import { curatedAirportStubs } from "./starterAirportData";

/**
 * Raw airport records for the starter Ops Map, generated from `data/airports.json`.
 *
 * Do not hand-edit these values. Regenerate them with
 * `pnpm --filter @airline-career-sim/game-data generate:map-starter`.
 */
export const mapStarterRawAirports = generatedMapStarterRawAirports;

/**
 * All curated starter airports from the existing game-data package.
 *
 * The starter map shows every airport the curated starter data knows about as a known,
 * locked airport until live game state drives unlock status.
 */
export const mapStarterLockedAirports = curatedAirportStubs;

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
