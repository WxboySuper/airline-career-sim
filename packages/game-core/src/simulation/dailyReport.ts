import type { AircraftInstanceId, FlightId, SaveGame } from "@airline-career-sim/shared";

import { buildOperatingDayLookupIndex, type OperatingDayLookupIndex } from "./lookupIndex";
import { calculateFlightPassengersWithIndex } from "./revenue";
import type { ScheduledFlightOutcome } from "./types";

/** Describes the reported result and engine-recorded finances for one flight. */
export type DailyFlightReportLine = {
  flightId: FlightId;
  aircraftInstanceId: AircraftInstanceId;
  status: "completed" | "delayed" | "cancelled";
  delayMinutes: number;
  cancellationReason?: NonNullable<ScheduledFlightOutcome["cancellationReason"]>;
  revenue: number;
  operatingCost: number;
  maintenanceCost: number;
};

/** Describes one aircraft's condition before and after the day's wear was applied. */
export type DailyAircraftConditionChange = {
  aircraftInstanceId: AircraftInstanceId;
  conditionBefore: number;
  conditionAfter: number;
  change: number;
};

/** Summarizes the outcomes and recorded financial and aircraft changes for one operating day. */
export type DailyOperationsReport = {
  date: string;
  flights: DailyFlightReportLine[];
  totals: {
    revenue: number;
    operatingCost: number;
    maintenanceCost: number;
    net: number;
  };
  passengersCarried: number;
  aircraftConditionChanges: DailyAircraftConditionChange[];
  notableEvents: string[];
};

type DailyOperationsReportInput = {
  date: string;
  flightOutcomes: readonly ScheduledFlightOutcome[];
  saveBefore: SaveGame;
  financialResult: SaveGame;
  wearResult: SaveGame;
};

type FlightFinancialSummary = {
  revenue?: number;
  operatingCost?: number;
  maintenanceCost?: number;
};

/**
 * Groups newly added daily transactions by `flightId` in a single pass, keeping the first
 * matching transaction per financial category to preserve `Array.prototype.find` semantics.
 */
const indexDailyFlightTransactions = (
  transactionHistory: SaveGame["financeState"]["transactionHistory"],
  startIndex: number
): Map<FlightId, FlightFinancialSummary> => {
  const byFlightId = new Map<FlightId, FlightFinancialSummary>();
  for (let index = startIndex; index < transactionHistory.length; index += 1) {
    const transaction = transactionHistory[index];
    if (!transaction?.flightId) continue;
    let summary = byFlightId.get(transaction.flightId);
    if (!summary) {
      summary = {};
      byFlightId.set(transaction.flightId, summary);
    }
    if (transaction.category === "passenger-revenue" && summary.revenue === undefined) {
      summary.revenue = transaction.amount;
    } else if (transaction.category === "fuel" && summary.operatingCost === undefined) {
      summary.operatingCost = Math.abs(transaction.amount);
    } else if (transaction.category === "maintenance" && summary.maintenanceCost === undefined) {
      summary.maintenanceCost = Math.abs(transaction.amount);
    }
  }
  return byFlightId;
};

/**
 * Builds a daily report from flight outcomes and the saves returned by finance and wear systems.
 * Financial amounts come directly from new transaction records; condition changes come from the
 * before and after aircraft states.
 *
 * @param input - Outcomes, operating date, and engine saves before and after finance and wear.
 * @returns A report containing per-flight results, daily totals, condition changes, and events.
 */
export const buildDailyOperationsReport = (
  input: DailyOperationsReportInput
): DailyOperationsReport =>
  buildDailyOperationsReportWithIndex(input, buildOperatingDayLookupIndex(input.saveBefore));

/**
 * Builds a daily report using a pre-built operating-day lookup index.
 *
 * @param input - Outcomes, operating date, and engine saves before and after finance and wear.
 * @param lookup - Pre-built lookup maps from `saveBefore`.
 * @returns A report containing per-flight results, daily totals, condition changes, and events.
 */
export const buildDailyOperationsReportWithIndex = (
  input: DailyOperationsReportInput,
  lookup: OperatingDayLookupIndex
): DailyOperationsReport => {
  const transactionsByFlightId = indexDailyFlightTransactions(
    input.financialResult.financeState.transactionHistory,
    input.saveBefore.financeState.transactionHistory.length
  );
  const flights = input.flightOutcomes.map((outcome): DailyFlightReportLine => {
    const summary = outcome.operated ? transactionsByFlightId.get(outcome.flightId) : undefined;
    const revenue = summary?.revenue ?? 0;
    const operatingCost = summary?.operatingCost ?? 0;
    const maintenanceCost = summary?.maintenanceCost ?? 0;

    return {
      flightId: outcome.flightId,
      aircraftInstanceId: outcome.aircraftInstanceId,
      status: !outcome.operated ? "cancelled" : outcome.delayMinutes > 0 ? "delayed" : "completed",
      delayMinutes: outcome.delayMinutes,
      ...(outcome.cancellationReason ? { cancellationReason: outcome.cancellationReason } : {}),
      revenue,
      operatingCost,
      maintenanceCost
    };
  });

  const totals = flights.reduce(
    (sum, flight) => ({
      revenue: sum.revenue + flight.revenue,
      operatingCost: sum.operatingCost + flight.operatingCost,
      maintenanceCost: sum.maintenanceCost + flight.maintenanceCost
    }),
    { revenue: 0, operatingCost: 0, maintenanceCost: 0 }
  );
  const aircraftConditionChanges = input.wearResult.aircraft.flatMap((after) => {
    const before = lookup.aircraftById.get(after.id);
    if (!before || before.condition === after.condition) return [];
    return [
      {
        aircraftInstanceId: after.id,
        conditionBefore: before.condition,
        conditionAfter: after.condition,
        change: after.condition - before.condition
      }
    ];
  });

  const notableEvents = flights.flatMap((flight) => {
    if (flight.status === "cancelled") {
      return [
        `Flight ${flight.flightId} was cancelled: ${flight.cancellationReason ?? "unknown reason"}.`
      ];
    }
    if (flight.status === "delayed")
      return [`Flight ${flight.flightId} was delayed ${flight.delayMinutes} minutes.`];
    return [];
  });

  return {
    date: input.date,
    flights,
    totals: { ...totals, net: totals.revenue - totals.operatingCost - totals.maintenanceCost },
    passengersCarried: input.flightOutcomes.reduce(
      (sum, outcome) => sum + calculateFlightPassengersWithIndex(outcome, lookup),
      0
    ),
    aircraftConditionChanges,
    notableEvents: notableEvents.slice(0, 5)
  };
};
