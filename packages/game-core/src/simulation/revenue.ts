import type { SaveGame } from "@airline-career-sim/shared";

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
  const transactions = outcomes.flatMap((outcome) =>
    outcome.operated ? createFlightTransactions(save, outcome) : []
  );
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
  save: SaveGame,
  outcome: ScheduledFlightOutcome
): SaveGame["financeState"]["transactionHistory"] => {
  const flight = findFlight(save, outcome.flightId);
  const route = save.routes.find((item) => item.id === flight?.routeId);
  const aircraft = save.aircraft.find((item) => item.id === outcome.aircraftInstanceId);
  const aircraftType = aircraft
    ? save.aircraftTypes.find((item) => item.id === aircraft.aircraftTypeId)
    : undefined;
  if (!flight || !route || !aircraft || !aircraftType) return [];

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

const findFlight = (save: SaveGame, flightId: ScheduledFlightOutcome["flightId"]) =>
  save.schedules.flatMap((schedule) => schedule.flights).find((flight) => flight.id === flightId);
