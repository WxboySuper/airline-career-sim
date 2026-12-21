import type { AirportClass, AirportId, RouteId } from "@airline-career-sim/shared";

/** Geographic coordinate used by map transforms and great-circle geometry. */
export interface LonLat {
  longitude: number;
  latitude: number;
}

/** Airport shape fed into the Ops Map by the game client. */
export interface MapAirport {
  id: AirportId;
  icao: string;
  iata?: string;
  name: string;
  city: string;
  state?: string;
  country: string;
  latitude: number;
  longitude: number;
  /** Gameplay airport class, when curated data exists for the airport. */
  airportClass?: AirportClass;
  /** Whether the airline can currently use this airport. */
  unlocked: boolean;
}

/** Route shape fed into the Ops Map by the game client. */
export interface MapRoute {
  id: RouteId;
  originAirportId: AirportId;
  destinationAirportId: AirportId;
}

/** A map entity selected by clicking an airport or route. */
export type MapSelection =
  { kind: "airport"; airportId: AirportId } | { kind: "route"; routeId: RouteId };

/** Props for the full-screen Ops Map. */
export interface MapViewProps {
  airports: readonly MapAirport[];
  routes: readonly MapRoute[];
  homeAirportId: AirportId;
  onSelect?: (selection: MapSelection) => void;
}
