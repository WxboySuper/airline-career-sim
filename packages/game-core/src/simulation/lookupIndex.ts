import type {
  AircraftInstance,
  AircraftInstanceId,
  AircraftType,
  AircraftTypeId,
  FlightId,
  Route,
  RouteId,
  SaveGame,
  ScheduledFlight
} from "@airline-career-sim/shared";

/**
 * Per-day constant-time lookup index built once from a save before running operating-day stages.
 */
export type OperatingDayLookupIndex = {
  flightsById: ReadonlyMap<FlightId, ScheduledFlight>;
  routesById: ReadonlyMap<RouteId, Route>;
  aircraftById: ReadonlyMap<AircraftInstanceId, AircraftInstance>;
  aircraftTypesById: ReadonlyMap<AircraftTypeId, AircraftType>;
};

/**
 * Subset of the operating-day lookup index used when resolving aircraft and aircraft types.
 */
export type AircraftLookupIndex = Pick<
  OperatingDayLookupIndex,
  "aircraftById" | "aircraftTypesById"
>;

/**
 * Indexes a list of entities by their `id`, preserving first-match semantics identical to `Array.prototype.find`.
 *
 * @param items - Entities to index.
 * @returns A map from entity ID to the first matching entity in the input list.
 */
const indexById = <TId, TItem extends { id: TId }>(items: readonly TItem[]): Map<TId, TItem> => {
  const map = new Map<TId, TItem>();
  for (const item of items) {
    if (!map.has(item.id)) {
      map.set(item.id, item);
    }
  }
  return map;
};

/**
 * Indexes all scheduled flights across all schedules by `FlightId`, preserving first-match semantics.
 *
 * @param schedules - Schedules from the save state.
 * @returns A map from flight ID to the first matching scheduled flight.
 */
const indexFlightsById = (schedules: SaveGame["schedules"]): Map<FlightId, ScheduledFlight> => {
  const map = new Map<FlightId, ScheduledFlight>();
  for (const schedule of schedules) {
    for (const flight of schedule.flights) {
      if (!map.has(flight.id)) {
        map.set(flight.id, flight);
      }
    }
  }
  return map;
};

/**
 * Builds the full per-day lookup index mapping flights, routes, aircraft, and aircraft types by ID.
 *
 * @param save - Save state to index.
 * @returns Constant-time lookup maps for the operating day.
 */
export const buildOperatingDayLookupIndex = (save: SaveGame): OperatingDayLookupIndex => ({
  flightsById: indexFlightsById(save.schedules),
  routesById: indexById(save.routes),
  aircraftById: indexById(save.aircraft),
  aircraftTypesById: indexById(save.aircraftTypes)
});

/**
 * Builds aircraft and aircraft-type lookup maps for standalone flight outcome simulation.
 *
 * @param save - Save state to index.
 * @returns Constant-time lookup maps for aircraft instances and aircraft types.
 */
export const buildAircraftLookupIndex = (save: SaveGame): AircraftLookupIndex => ({
  aircraftById: indexById(save.aircraft),
  aircraftTypesById: indexById(save.aircraftTypes)
});

/**
 * Builds an aircraft instance lookup map for standalone daily operations reporting.
 *
 * @param aircraft - Aircraft instances from the pre-wear save state.
 * @returns Constant-time lookup map from aircraft instance ID to aircraft instance.
 */
export const buildAircraftByIdIndex = (
  aircraft: SaveGame["aircraft"]
): ReadonlyMap<AircraftInstanceId, AircraftInstance> => indexById(aircraft);
