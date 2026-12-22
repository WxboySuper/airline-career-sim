import type { AirportClass, AirportId, CuratedAirport, SaveGame } from "@airline-career-sim/shared";
import { canOpenRoute } from "./authority";
import type { RouteAuthorityError, RouteAuthorityStatus, RouteOpenCandidate } from "./authority";

/** Which end of a candidate route an airport check applies to. */
export type RouteAirportRole = "origin" | "destination";

/** Stable error code: the airport id does not resolve to a record in the save. */
export const AIRPORT_MISSING = "airport-missing";

/** Stable error code: the airline has not unlocked the airport. */
export const AIRPORT_LOCKED = "airport-locked";

/** Stable error code: the airport's class is not open to the airline in Act 1. */
export const AIRPORT_CLASS_NOT_ALLOWED = "airport-class-not-allowed";

/** Error for an airport that the save cannot resolve to a record. */
export type AirportMissingError = {
  code: typeof AIRPORT_MISSING;
  role: RouteAirportRole;
  airportId: AirportId;
};

/** Error for an airport the airline has not unlocked. */
export type AirportLockedError = {
  code: typeof AIRPORT_LOCKED;
  role: RouteAirportRole;
  airportId: AirportId;
};

/** Error for an unlocked airport whose class the airline cannot serve in Act 1. */
export type AirportClassNotAllowedError = {
  code: typeof AIRPORT_CLASS_NOT_ALLOWED;
  role: RouteAirportRole;
  airportId: AirportId;
  airportClass: AirportClass;
};

/** Every reason one airport on a candidate route can be refused. */
export type RouteAirportEligibilityError =
  AirportMissingError | AirportLockedError | AirportClassNotAllowedError;

/** Every reason `checkRouteEligibility` can refuse a candidate route. */
export type RouteEligibilityError = RouteAirportEligibilityError | RouteAuthorityError;

/** Candidate route to check: a route kind plus its two airports. */
export type RouteEligibilityCandidate = RouteOpenCandidate & {
  originAirportId: AirportId;
  destinationAirportId: AirportId;
};

/** Structured result of a single airport check. */
export type AirportEligibilityResult =
  { ok: true; value: CuratedAirport } | { ok: false; error: RouteAirportEligibilityError };

/** Structured result of checking both airports on a candidate route. */
export type RouteAirportsResult =
  | { ok: true; value: { origin: CuratedAirport; destination: CuratedAirport } }
  | { ok: false; error: RouteAirportEligibilityError };

/** Structured result of the full route eligibility check. */
export type RouteEligibilityResult =
  | {
      ok: true;
      value: {
        authority: RouteAuthorityStatus;
        origin: CuratedAirport;
        destination: CuratedAirport;
      };
    }
  | { ok: false; error: RouteEligibilityError };

/**
 * Airport classes the airline may serve during Act 1.
 *
 * docs/ActOne.md allows Local Field, Community Airport, and "limited Regional Airport access".
 * Local Field and Community are open by class. Regional is listed here too, but only an
 * airport the airline has explicitly unlocked passes: the unlock check runs before this class
 * check, so a locked regional airport reports `airport-locked`. Commercial, Major, and
 * Global Gateway airports (hub-scale, and Act 1 has no hub mechanics) are refused with
 * `airport-class-not-allowed`.
 * TODO: define the feature unlocks that widen regional and larger class access in later acts.
 */
export const ACT_ONE_OPEN_AIRPORT_CLASSES: readonly AirportClass[] = [
  "airstrip",
  "community",
  "regional"
];

/**
 * Checks whether Act 1 lets the airline serve an airport class.
 *
 * @param airportClass - Curated class of the airport.
 * @returns True when the class appears in the Act 1 open list.
 */
const isAirportClassOpenInActOne = (airportClass: AirportClass): boolean =>
  ACT_ONE_OPEN_AIRPORT_CLASSES.includes(airportClass);

/**
 * Checks one airport on a candidate route against the save.
 *
 * Checks in order: the airport record exists, the airline has unlocked it, then its class is
 * open in Act 1. The first failure is returned. Pure: never changes the save.
 *
 * @param save - Save state to inspect.
 * @param role - Whether the airport is the route origin or destination.
 * @param airportId - Airport to check.
 * @returns The airport record on success, or an error naming the airport and the reason.
 */
export const checkAirportEligibility = (
  save: SaveGame,
  role: RouteAirportRole,
  airportId: AirportId
): AirportEligibilityResult => {
  const airport = save.airports.find((item) => item.id === airportId);
  if (!airport) {
    return { ok: false, error: { code: AIRPORT_MISSING, role, airportId } };
  }
  if (!save.unlockedAirportIds.includes(airportId)) {
    return { ok: false, error: { code: AIRPORT_LOCKED, role, airportId } };
  }
  if (!isAirportClassOpenInActOne(airport.airportClass)) {
    return {
      ok: false,
      error: {
        code: AIRPORT_CLASS_NOT_ALLOWED,
        role,
        airportId,
        airportClass: airport.airportClass
      }
    };
  }
  return { ok: true, value: airport };
};

/**
 * Checks both airports on a candidate route. The origin is checked first.
 *
 * @param save - Save state to inspect.
 * @param originAirportId - Route origin.
 * @param destinationAirportId - Route destination.
 * @returns Both airport records on success, or the first refusal (origin before destination).
 */
export const checkRouteAirportEligibility = (
  save: SaveGame,
  originAirportId: AirportId,
  destinationAirportId: AirportId
): RouteAirportsResult => {
  const origin = checkAirportEligibility(save, "origin", originAirportId);
  if (!origin.ok) {
    return origin;
  }
  const destination = checkAirportEligibility(save, "destination", destinationAirportId);
  if (!destination.ok) {
    return destination;
  }
  return { ok: true, value: { origin: origin.value, destination: destination.value } };
};

/**
 * Checks whether a candidate route can be opened: route authority first, then both airports.
 *
 * Composes `canOpenRoute` without changing it. Authority refusals (`authority-insufficient`,
 * `route-limit-reached`) are returned before any airport check runs. Does not check aircraft
 * fit, distance, or runway, which stay in the aircraft suitability check. Does not mutate the save.
 *
 * @param save - Save state to inspect.
 * @param candidate - Route kind and airports the player wants to open.
 * @returns Authority status and both airport records on success, or a structured error.
 */
export const checkRouteEligibility = (
  save: SaveGame,
  candidate: RouteEligibilityCandidate
): RouteEligibilityResult => {
  const authority = canOpenRoute(save, { routeType: candidate.routeType });
  if (!authority.ok) {
    return authority;
  }
  const airports = checkRouteAirportEligibility(
    save,
    candidate.originAirportId,
    candidate.destinationAirportId
  );
  if (!airports.ok) {
    return airports;
  }
  return {
    ok: true,
    value: {
      authority: authority.value,
      origin: airports.value.origin,
      destination: airports.value.destination
    }
  };
};
