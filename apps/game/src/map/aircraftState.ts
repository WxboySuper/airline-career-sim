import type {
  AircraftInstance,
  AirlineLivery,
  AirportId,
  CuratedAirport,
  SaveGame,
  ScheduledFlight
} from "@airline-career-sim/shared";

import { buildGreatCircleCoordinates } from "./greatCircle";
import type { LonLat, MapAircraft } from "./types";

type DayCode = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";

const DAY_CODES: readonly DayCode[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const MINUTES_PER_DAY = 24 * 60;
const GREAT_CIRCLE_SEGMENTS = 64;

interface FlightWindow {
  flight: ScheduledFlight;
  departureMinutes: number;
  arrivalMinutes: number;
}

/**
 * Parses an HH:MM local schedule time into minutes after midnight.
 *
 * @param value - Time string in 24-hour HH:MM format.
 * @returns Minutes after midnight, or null when the value is invalid.
 */
export function parseScheduleMinutes(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

const hasValidCoordinates = (airport: CuratedAirport): boolean =>
  Number.isFinite(airport.latitude) && Number.isFinite(airport.longitude);

const airportCode = (airport: CuratedAirport): string =>
  airport.iata && airport.iata.length > 0 ? airport.iata : airport.icao;

const findAirport = (save: SaveGame, airportId: AirportId): CuratedAirport | undefined =>
  save.airports.find((airport) => airport.id === airportId);

const pointAlongRoute = (
  origin: LonLat,
  destination: LonLat,
  fraction: number
): { point: LonLat; headingDegrees: number } => {
  const coordinates = buildGreatCircleCoordinates(origin, destination, GREAT_CIRCLE_SEGMENTS);
  const clamped = Math.min(1, Math.max(0, fraction));
  const scaled = clamped * GREAT_CIRCLE_SEGMENTS;
  const index = Math.min(GREAT_CIRCLE_SEGMENTS - 1, Math.floor(scaled));
  const localFraction = scaled - index;
  const start = coordinates[index];
  const end = coordinates[index + 1];
  if (!start || !end) {
    return { point: origin, headingDegrees: 0 };
  }
  const longitude = start[0] + (end[0] - start[0]) * localFraction;
  const latitude = start[1] + (end[1] - start[1]) * localFraction;
  const averageLatitudeRadians = ((start[1] + end[1]) / 2) * (Math.PI / 180);
  const eastward = (end[0] - start[0]) * Math.cos(averageLatitudeRadians);
  const northward = end[1] - start[1];
  const heading = (Math.atan2(eastward, northward) * 180) / Math.PI;
  return {
    point: { longitude, latitude },
    headingDegrees: (heading + 360) % 360
  };
};

const activeFlightWindows = (
  save: SaveGame,
  aircraft: AircraftInstance,
  dayCode: DayCode
): FlightWindow[] => {
  const windows: FlightWindow[] = [];
  for (const schedule of save.schedules) {
    if (schedule.status !== "active" || schedule.aircraftInstanceId !== aircraft.id) continue;
    for (const flight of schedule.flights) {
      if (flight.status !== "active") continue;
      if (!flight.daysOfOperation.includes(dayCode)) continue;
      const departureMinutes = parseScheduleMinutes(flight.departureTimeLocal);
      if (departureMinutes === null) continue;
      windows.push({
        flight,
        departureMinutes,
        arrivalMinutes: departureMinutes + flight.blockTimeMinutes
      });
    }
  }
  return windows.sort((left, right) => left.departureMinutes - right.departureMinutes);
};

const parkedAircraft = (
  aircraft: AircraftInstance,
  airport: CuratedAirport,
  livery: AirlineLivery | undefined
): MapAircraft => ({
  id: aircraft.id,
  aircraftTypeId: aircraft.aircraftTypeId,
  registration: aircraft.registration,
  livery,
  latitude: airport.latitude,
  longitude: airport.longitude,
  headingDegrees: 0,
  status: "parked",
  airportId: airport.id
});

/**
 * Derives one aircraft's real map position from its active schedule and the save's game clock.
 *
 * The aircraft is airborne while the current game time is inside an active flight window on an
 * operating day, and parked at the last arrived airport (or its assigned base) otherwise.
 * When no schedule is active, the aircraft is parked at its assigned base.
 *
 * @param save - Save supplying game time, airports, schedules, and airline livery.
 * @param aircraft - Aircraft instance to locate.
 * @returns Map aircraft with coordinates and heading, or null when no valid base exists.
 */
export function deriveMapAircraft(save: SaveGame, aircraft: AircraftInstance): MapAircraft | null {
  const livery = save.airline.livery;
  const base = findAirport(save, aircraft.assignedBase);
  const now = new Date(save.currentGameTime);
  if (Number.isNaN(now.getTime())) {
    return base && hasValidCoordinates(base) ? parkedAircraft(aircraft, base, livery) : null;
  }
  const dayCode = DAY_CODES[now.getUTCDay()];
  if (!dayCode) {
    return base && hasValidCoordinates(base) ? parkedAircraft(aircraft, base, livery) : null;
  }
  const nowMinutes =
    now.getUTCHours() * 60 +
    now.getUTCMinutes() +
    now.getUTCSeconds() / 60 +
    now.getUTCMilliseconds() / 60_000;
  const windows = activeFlightWindows(save, aircraft, dayCode);
  let parkedAirport = base;

  for (const window of windows) {
    if (nowMinutes >= window.arrivalMinutes) {
      const arrived = findAirport(save, window.flight.destinationAirportId);
      if (arrived) parkedAirport = arrived;
      continue;
    }
    if (nowMinutes < window.departureMinutes) break;

    const origin = findAirport(save, window.flight.originAirportId);
    const destination = findAirport(save, window.flight.destinationAirportId);
    if (
      !origin ||
      !destination ||
      !hasValidCoordinates(origin) ||
      !hasValidCoordinates(destination)
    ) {
      break;
    }
    const duration = Math.max(1, window.arrivalMinutes - window.departureMinutes);
    const fraction = (nowMinutes - window.departureMinutes) / duration;
    const position = pointAlongRoute(origin, destination, fraction);
    return {
      id: aircraft.id,
      aircraftTypeId: aircraft.aircraftTypeId,
      registration: aircraft.registration,
      livery,
      latitude: position.point.latitude,
      longitude: position.point.longitude,
      headingDegrees: position.headingDegrees,
      status: "airborne",
      routeId: window.flight.routeId,
      originCode: airportCode(origin),
      destinationCode: airportCode(destination)
    };
  }

  if (!parkedAirport || !hasValidCoordinates(parkedAirport)) return null;
  return parkedAircraft(aircraft, parkedAirport, livery);
}

/**
 * Derives map positions for every aircraft in the save fleet.
 *
 * @param save - Save supplying fleet, schedules, airports, and game time.
 * @returns Map aircraft entries with valid coordinates.
 */
export function deriveMapAircraftFleet(save: SaveGame): MapAircraft[] {
  const entries: MapAircraft[] = [];
  for (const aircraft of save.aircraft) {
    const located = deriveMapAircraft(save, aircraft);
    if (located) entries.push(located);
  }
  return entries;
}

/**
 * Returns minutes after midnight for a UTC timestamp, exposed for deterministic tests.
 *
 * @param iso - ISO timestamp.
 * @returns Minutes after midnight including fractional minutes, or null when invalid.
 */
export function getUtcMinutesOfDay(iso: string): number | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const minutes =
    date.getUTCHours() * 60 +
    date.getUTCMinutes() +
    date.getUTCSeconds() / 60 +
    date.getUTCMilliseconds() / 60_000;
  return minutes % MINUTES_PER_DAY;
}
