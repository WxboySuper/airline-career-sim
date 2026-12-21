import type { AirportClass, AirportId, RawAirportEntry, RouteId } from "@airline-career-sim/shared";

/**
 * Raw airport records for the starter Ops Map, normalized from `data/airports.json`.
 *
 * These are the two real-world airports used by the first map view: Chicago O'Hare (home)
 * and Milwaukee Mitchell (destination of the starter route).
 */
export const mapStarterRawAirports = {
  KORD: {
    icao: "KORD",
    iata: "ORD",
    name: "Chicago O'Hare International Airport",
    city: "Chicago",
    state: "Illinois",
    country: "US",
    elevationFeet: 672,
    latitude: 41.97859955,
    longitude: -87.90480042,
    timezone: "America/Chicago"
  },
  KMKE: {
    icao: "KMKE",
    iata: "MKE",
    name: "General Mitchell International Airport",
    city: "Milwaukee",
    state: "Wisconsin",
    country: "US",
    elevationFeet: 723,
    latitude: 42.9472007751,
    longitude: -87.8965988159,
    timezone: "America/Chicago"
  }
} as const satisfies Record<string, RawAirportEntry>;

/**
 * Known but locked starter airports from the existing curated starter data.
 *
 * These keep the map's locked-airport treatment visible before real game state drives it.
 */
export const mapStarterLockedAirports = [
  {
    icao: "KALO",
    iata: "ALO",
    name: "Waterloo Regional Airport",
    city: "Waterloo",
    state: "IA",
    country: "United States",
    elevationFeet: 873,
    latitude: 42.5571,
    longitude: -92.4003,
    timezone: "America/Chicago",
    airportClass: "community"
  },
  {
    icao: "KMCW",
    iata: "MCW",
    name: "Mason City Municipal Airport",
    city: "Mason City",
    state: "IA",
    country: "United States",
    elevationFeet: 1214,
    latitude: 43.1578,
    longitude: -93.3313,
    timezone: "America/Chicago",
    airportClass: "community"
  }
] as const satisfies readonly (RawAirportEntry & { airportClass: AirportClass })[];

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
