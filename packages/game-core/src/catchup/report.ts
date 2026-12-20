import type { SaveGame } from "@airline-career-sim/shared";

import type {
  DailyAircraftConditionChange,
  DailyOperationsReport
} from "../simulation/dailyReport";
import type { OperationsCatchUpValue } from "./run";
import type { CatchUpStopReason } from "./stop";

/** Upper bound on the notable events listed in one catch-up report. Extra events are dropped. */
export const MAX_CATCH_UP_NOTABLE_EVENTS = 10;

/**
 * Plain-language explanation for each stop reason. The map is keyed by `CatchUpStopReason`, so a
 * new reason cannot be added without also writing its player-facing text.
 */
const CATCH_UP_STOP_MESSAGES: Record<CatchUpStopReason, string> = {
  "cash-below-emergency-threshold":
    "Cash reached the emergency level, so catch-up stopped. Review your finances before the airline keeps flying.",
  "aircraft-grounded":
    "An aircraft was grounded, so catch-up stopped. Decide how to cover its scheduled flights.",
  "maintenance-blocks-service":
    "A flight was cancelled because its aircraft was unavailable for maintenance, so catch-up stopped.",
  "schedule-invalid":
    "A flight could not run because operations were not ready, so catch-up stopped. Check the route and schedule.",
  "aircraft-condition-critical":
    "An aircraft reached critical condition, so catch-up stopped. Decide whether to schedule maintenance.",
  "catch-up-cap-reached":
    "Catch-up reached its pace cap, so the remaining converted time was not simulated."
};

/** Describes why catch-up stopped early, with the reason as data and a sentence for the player. */
export type CatchUpStopExplanation = {
  reason: CatchUpStopReason;
  message: string;
  stoppedOnDate: string;
};

/** Describes the first and last operating dates in a catch-up run. Both are null when no day ran. */
export type CatchUpPeriod = {
  startDate: string | null;
  endDate: string | null;
};

/** Sums the money recorded across the days of a catch-up run. `costs` is operating plus maintenance. */
export type CatchUpTotals = {
  revenue: number;
  operatingCost: number;
  maintenanceCost: number;
  costs: number;
  net: number;
};

/**
 * Counts flight outcomes across a catch-up run. `operated` includes delayed flights. `onTimeRate`
 * is on-time operated flights divided by all scheduled flights, or null when none were scheduled.
 */
export type CatchUpFlightCounts = {
  scheduled: number;
  operated: number;
  delayed: number;
  cancelled: number;
  onTimeRate: number | null;
};

/**
 * Summarizes one catch-up run for the player. It is built from the daily operating reports and is
 * separate from `DailyOperationsReport`, which describes a single day.
 */
export type CatchUpReport = {
  period: CatchUpPeriod;
  daysSimulated: number;
  totals: CatchUpTotals;
  flights: CatchUpFlightCounts;
  aircraftConditionChanges: DailyAircraftConditionChange[];
  notableEvents: string[];
  stop: CatchUpStopExplanation | null;
};

/** Inputs for a catch-up report: the save before the run and the run's output. */
export type CatchUpReportInput = {
  saveBefore: SaveGame;
  result: OperationsCatchUpValue;
};

/**
 * Builds a catch-up report by aggregating the daily reports of one catch-up run. Totals and flight
 * counts are sums over the days, so they equal the sum of the daily reports. Condition changes
 * compare the aircraft before the first day with the aircraft after the last day. The stop
 * explanation is present exactly when the run stopped early.
 *
 * @param input - The save before the run and the catch-up result.
 * @returns The aggregated report for the run, with an empty period and zero totals for a zero-day run.
 */
export const buildCatchUpReport = (input: CatchUpReportInput): CatchUpReport => {
  const { saveBefore, result } = input;
  const { reports } = result;
  return {
    period: buildPeriod(reports),
    daysSimulated: reports.length,
    totals: sumTotals(reports),
    flights: countFlights(reports),
    aircraftConditionChanges: buildConditionChanges(saveBefore, result.save),
    notableEvents: collectNotableEvents(reports),
    stop: describeStop(result)
  };
};

/**
 * Returns the first and last operating dates of the run.
 *
 * @param reports - The daily reports for the days that ran, in order.
 * @returns The period from the first report date to the last, or nulls when no day ran.
 */
const buildPeriod = (reports: readonly DailyOperationsReport[]): CatchUpPeriod => {
  const first = reports[0];
  const last = reports[reports.length - 1];
  return { startDate: first ? first.date : null, endDate: last ? last.date : null };
};

/**
 * Sums the daily totals and derives costs and net for the whole run.
 *
 * @param reports - The daily reports for the days that ran.
 * @returns Revenue, operating cost, maintenance cost, combined costs, and net across all days.
 */
const sumTotals = (reports: readonly DailyOperationsReport[]): CatchUpTotals => {
  const sums = reports.reduce(
    (acc, report) => ({
      revenue: acc.revenue + report.totals.revenue,
      operatingCost: acc.operatingCost + report.totals.operatingCost,
      maintenanceCost: acc.maintenanceCost + report.totals.maintenanceCost
    }),
    { revenue: 0, operatingCost: 0, maintenanceCost: 0 }
  );
  const costs = sums.operatingCost + sums.maintenanceCost;
  return { ...sums, costs, net: sums.revenue - costs };
};

/**
 * Counts flight statuses across every day of the run.
 *
 * @param reports - The daily reports for the days that ran.
 * @returns Scheduled, operated, delayed, and cancelled counts, with the on-time rate.
 */
const countFlights = (reports: readonly DailyOperationsReport[]): CatchUpFlightCounts => {
  const statuses = reports.flatMap((report) => report.flights.map((flight) => flight.status));
  const scheduled = statuses.length;
  const cancelled = statuses.filter((status) => status === "cancelled").length;
  const delayed = statuses.filter((status) => status === "delayed").length;
  const operated = scheduled - cancelled;
  const onTime = operated - delayed;
  return {
    scheduled,
    operated,
    delayed,
    cancelled,
    onTimeRate: scheduled === 0 ? null : onTime / scheduled
  };
};

/**
 * Lists aircraft whose condition differs between the save before the first day and the save after
 * the last day. Aircraft missing from either save are skipped, as in the daily report.
 *
 * @param saveBefore - The save before the first catch-up day.
 * @param saveAfter - The save after the last catch-up day.
 * @returns One change per aircraft whose condition moved over the run.
 */
const buildConditionChanges = (
  saveBefore: SaveGame,
  saveAfter: SaveGame
): DailyAircraftConditionChange[] =>
  saveAfter.aircraft.flatMap((after) => {
    const before = saveBefore.aircraft.find((aircraft) => aircraft.id === after.id);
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

/**
 * Gathers the notable events from every day in order and keeps the first few.
 *
 * @param reports - The daily reports for the days that ran.
 * @returns At most `MAX_CATCH_UP_NOTABLE_EVENTS` event descriptions.
 */
const collectNotableEvents = (reports: readonly DailyOperationsReport[]): string[] =>
  reports.flatMap((report) => report.notableEvents).slice(0, MAX_CATCH_UP_NOTABLE_EVENTS);

/**
 * Builds the stop explanation when the run ended on a blocking rule or the pace cap.
 *
 * @param result - The catch-up result, including the stop reason and the date it stopped.
 * @returns The explanation, or null when the run was not stopped early.
 */
const describeStop = (result: OperationsCatchUpValue): CatchUpStopExplanation | null => {
  const { stoppedEarly, stopReason, stoppedOnDate } = result;
  if (!stoppedEarly || !stopReason || !stoppedOnDate) return null;
  return {
    reason: stopReason,
    message: CATCH_UP_STOP_MESSAGES[stopReason],
    stoppedOnDate
  };
};
