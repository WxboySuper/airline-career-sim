import type { SaveGame } from "@airline-career-sim/shared";

import { buildOperatingDayLookupIndex, type OperatingDayLookupIndex } from "./lookupIndex";
import type { ScheduledFlightOutcome } from "./types";

const DISTANCE_PER_FARE_UNIT_NM = 100;
const OPERATING_COST_PER_BLOCK_HOUR = 350;
const MAINTENANCE_COST_PER_BLOCK_HOUR = 90;

/**
 * Applies passenger revenue and flight operating costs for operated outcomes.
 * Passenger load uses the route's local market interest, while fare scales by route distance.
 * Costs use the catalog's relative operating and maintenance ratings per flown block hour.
 *
 * @param save - Save state to update.
 * @param outcomes - Flight outcomes for the operating period.
 * @returns A new save with cash balances and transaction history updated.
 */
export const applyFlightFinancialOutcomes = (
  save: SaveGame,
  outcomes: readonly ScheduledFlightOutcome[]
): SaveGame => {
  if (!outcomes.some((outcome) => outcome.operated)) return save;
  return applyFlightFinancialOutcomesWithIndex(save, outcomes, buildOperatingDayLookupIndex(save));
};

/**
 * Applies passenger revenue and flight operating costs for operated outcomes using a pre-built lookup index.
 *
 * @param save - Save state to update.
 * @param outcomes - Flight outcomes for the operating period.
 * @param lookup - Pre-built lookup maps for flights, routes, aircraft, and aircraft types.
 * @returns A new save with cash balances and transaction history updated.
 */
export const applyFlightFinancialOutcomesWithIndex = (
  save: SaveGame,
  outcomes: readonly ScheduledFlightOutcome[],
  lookup: OperatingDayLookupIndex
): SaveGame => {
  const transactions: SaveGame["financeState"]["transactionHistory"] = [];
  for (const outcome of outcomes) {
    if (!outcome.operated) continue;
    transactions.push(...createFlightTransactions(outcome, lookup));
  }
  if (transactions.length === 0) return save;

  const netCashChange = transactions.reduce((sum, transaction) => sum + transaction.amount, 0);
  const currentCash = save.financeState.currentCash + netCashChange;
  return {
    ...save,
    airline: { ...save.airline, cash: currentCash },
    financeState: {
      ...save.financeState,
      currentCash,
      transactionHistory: [...save.financeState.transactionHistory, ...transactions]
    }
  };
};

const createFlightTransactions = (
  outcome: ScheduledFlightOutcome,
  lookup: OperatingDayLookupIndex
): SaveGame["financeState"]["transactionHistory"] => {
  const context = resolveFlightPassengerContextWithIndex(outcome, lookup);
  if (!context) return [];
  const { route, aircraft, aircraftType } = context;

  const blockHours = outcome.blockTimeActuallyFlownMinutes / 60;
  const passengers = Math.min(
    aircraftType.capacity,
    Math.floor((aircraftType.capacity * route.marketPlaceholder.localPassengerInterest) / 100)
  );
  const revenue = Math.round(
    (passengers * route.fare * route.distanceNm) / DISTANCE_PER_FARE_UNIT_NM
  );
  const operatingCost = Math.round(
    blockHours * OPERATING_COST_PER_BLOCK_HOUR * (aircraftType.operatingCostRating / 100)
  );
  const maintenanceCost = Math.round(
    blockHours * MAINTENANCE_COST_PER_BLOCK_HOUR * (aircraftType.maintenanceCostRating / 100)
  );
  const transactionKey = `${outcome.operatingDate}-${outcome.flightId}`;

  return [
    {
      id: `passenger-revenue:${transactionKey}`,
      occurredAt: `${outcome.operatingDate}T00:00:00.000Z`,
      amount: revenue,
      category: "passenger-revenue",
      memo: `Passenger revenue for ${outcome.flightId}`,
      relatedAircraftId: aircraft.id,
      relatedRouteId: route.id,
      flightId: outcome.flightId
    },
    {
      id: `fuel:${transactionKey}`,
      occurredAt: `${outcome.operatingDate}T00:00:00.000Z`,
      amount: -operatingCost,
      category: "fuel",
      memo: `Operating cost for ${outcome.flightId}`,
      relatedAircraftId: aircraft.id,
      relatedRouteId: route.id,
      flightId: outcome.flightId
    },
    {
      id: `maintenance:${transactionKey}`,
      occurredAt: `${outcome.operatingDate}T00:00:00.000Z`,
      amount: -maintenanceCost,
      category: "maintenance",
      memo: `Maintenance cost for ${outcome.flightId}`,
      relatedAircraftId: aircraft.id,
      relatedRouteId: route.id,
      flightId: outcome.flightId
    }
  ];
};
type FlightPassengerContext = {
  route: NonNullable<SaveGame["routes"][number]>;
  aircraft: NonNullable<SaveGame["aircraft"][number]>;
  aircraftType: NonNullable<SaveGame["aircraftTypes"][number]>;
};

/**
 * Resolves the schedule flight, route, aircraft, and aircraft type used for a flight outcome
 * from a pre-built operating-day lookup index.
 *
 * @param outcome - Flight outcome to match.
 * @param lookup - Pre-built lookup maps for flights, routes, aircraft, and aircraft types.
 * @returns The resolved records, or undefined when any referenced record is missing.
 */
const resolveFlightPassengerContextWithIndex = (
  outcome: ScheduledFlightOutcome,
  lookup: OperatingDayLookupIndex
): FlightPassengerContext | undefined => {
  const flight = lookup.flightsById.get(outcome.flightId);
  const route = flight ? lookup.routesById.get(flight.routeId) : undefined;
  const aircraft = lookup.aircraftById.get(outcome.aircraftInstanceId);
  const aircraftType = aircraft ? lookup.aircraftTypesById.get(aircraft.aircraftTypeId) : undefined;
  return flight && route && aircraft && aircraftType
    ? { route, aircraft, aircraftType }
    : undefined;
};

/**
 * Calculates how many passengers board one flight outcome using a pre-built lookup index.
 * Cancelled flights and outcomes with missing referenced records carry zero passengers.
 *
 * @param outcome - Flight outcome being evaluated.
 * @param lookup - Pre-built lookup maps for flights, routes, aircraft, and aircraft types.
 * @returns Nonnegative whole passenger count limited by aircraft capacity.
 */
export const calculateFlightPassengersWithIndex = (
  outcome: ScheduledFlightOutcome,
  lookup: OperatingDayLookupIndex
): number => {
  if (!outcome.operated) return 0;
  const context = resolveFlightPassengerContextWithIndex(outcome, lookup);
  if (!context) return 0;
  return Math.min(
    context.aircraftType.capacity,
    Math.floor(
      (context.aircraftType.capacity * context.route.marketPlaceholder.localPassengerInterest) / 100
    )
  );
};

/**
 * Calculates how many passengers board one flight outcome from route market interest and aircraft
 * capacity. Cancelled flights and outcomes with missing referenced records carry zero passengers.
 *
 * @param save - Save state supplying the route, aircraft, and aircraft type.
 * @param outcome - Flight outcome being evaluated.
 * @returns Nonnegative whole passenger count limited by aircraft capacity.
 */
export const calculateFlightPassengers = (
  save: SaveGame,
  outcome: ScheduledFlightOutcome
): number => {
  if (!outcome.operated) return 0;
  return calculateFlightPassengersWithIndex(outcome, buildOperatingDayLookupIndex(save));
};
