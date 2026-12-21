import type {
  AircraftInstanceId,
  AircraftTypeId,
  AirlineLivery,
  AirportClass,
  AirportId,
  RouteId
} from "@airline-career-sim/shared";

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

/** Aircraft position and state derived from a save's schedule and game clock. */
export interface MapAircraft {
  id: AircraftInstanceId;
  aircraftTypeId: AircraftTypeId;
  registration: string;
  livery?: AirlineLivery;
  latitude: number;
  longitude: number;
  headingDegrees: number;
  status: "parked" | "airborne";
  airportId?: AirportId;
  routeId?: RouteId;
  originCode?: string;
  destinationCode?: string;
}

/** A map entity selected by clicking an airport or route. */
export type MapSelection =
  { kind: "airport"; airportId: AirportId } | { kind: "route"; routeId: RouteId };

/** Props for the full-screen Ops Map. */
export interface MapViewProps {
  airports: readonly MapAirport[];
  routes: readonly MapRoute[];
  homeAirportId: AirportId;
  aircraft?: readonly MapAircraft[];
  livery?: AirlineLivery;
  selectedAirportId?: AirportId;
  onSelect?: (selection: MapSelection) => void;
  onSelectAircraft?: (aircraftId: AircraftInstanceId) => void;
}
