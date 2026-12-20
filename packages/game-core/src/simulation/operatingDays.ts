import type { FlightId } from "@airline-career-sim/shared";

import type { DailyOperationsReport } from "./dailyReport";
import type { ScheduledFlightOutcome } from "./types";

/** Aggregated flight facts for one operating date. */
export type OperatingDay = {
  /** Operating date the facts describe. */
  date: string;
  /** Flights scheduled for the date, whether they operated or not. */
  scheduledFlights: number;
  /** IDs of flights that operated. Delayed flights are included; cancelled flights are not. */
  operatedFlightIds: FlightId[];
};

/** Simulated operations used to build per-date operating-day facts. */
export type OperatingDayInput =
  | {
      /** Flight outcomes from one or more simulated operating days. */
      flightOutcomes: readonly ScheduledFlightOutcome[];
      /** Optional daily operations report for the same simulated operations. */
      dailyReport?: DailyOperationsReport;
    }
  | {
      /** Optional flight outcomes from one or more simulated operating days. */
      flightOutcomes?: readonly ScheduledFlightOutcome[];
      /** Daily operations report generated for a simulated operating day. */
      dailyReport: DailyOperationsReport;
    };

const DEFAULT_REQUIREMENT_TARGET = 1;

/**
 * Resolves a requirement target value, defaulting to one when omitted.
 *
 * @param targetValue - Explicit target value when present.
 * @returns The explicit target value or the default target.
 */
export const resolveRequirementTarget = (targetValue: number | undefined): number =>
  targetValue ?? DEFAULT_REQUIREMENT_TARGET;

/**
 * Groups flight outcomes by operating date and records the flights that operated.
 *
 * @param outcomes - Flight outcomes from one or more operating days.
 * @returns Operating days keyed by operating date.
 */
const summarizeFlightOutcomes = (
  outcomes: readonly ScheduledFlightOutcome[]
): Map<string, OperatingDay> => {
  const days = new Map<string, OperatingDay>();
  for (const outcome of outcomes) {
    const day = days.get(outcome.operatingDate) ?? {
      date: outcome.operatingDate,
      scheduledFlights: 0,
      operatedFlightIds: []
    };
    day.scheduledFlights += 1;
    if (outcome.operated) {
      day.operatedFlightIds.push(outcome.flightId);
    }
    days.set(outcome.operatingDate, day);
  }
  return days;
};

/**
 * Summarizes a daily operations report as one operating day. Completed and delayed
 * flights count as operated; cancelled flights count as scheduled only.
 *
 * @param report - Daily operations report to summarize.
 * @returns Operating day facts for the report date.
 */
const summarizeDailyReport = (report: DailyOperationsReport): OperatingDay => ({
  date: report.date,
  scheduledFlights: report.flights.length,
  operatedFlightIds: report.flights
    .filter((flight) => flight.status !== "cancelled")
    .map((flight) => flight.flightId)
});

/**
 * Collects operating days from flight outcomes and an optional daily report.
 * Flight outcomes take precedence when both describe the same date.
 *
 * @param input - Simulated operations supplied for the update.
 * @returns One operating day per date, ordered by when each date was first seen.
 */
export const collectOperatingDays = (input: OperatingDayInput): OperatingDay[] => {
  const days = summarizeFlightOutcomes(input.flightOutcomes ?? []);
  const report = input.dailyReport;
  if (report && !days.has(report.date)) {
    days.set(report.date, summarizeDailyReport(report));
  }
  return [...days.values()];
};

/**
 * Calculates one day's reliability as the percentage of scheduled flights that operated,
 * rounded down. Delayed flights count as operated.
 *
 * Rounding down means a day at 79.9 percent reads as 79, so it does not meet an 80 threshold.
 *
 * @param day - Operating day facts.
 * @returns Whole percentage from 0 to 100, or undefined when no flights were scheduled.
 */
export const calculateDailyReliabilityPercent = (day: OperatingDay): number | undefined => {
  if (day.scheduledFlights === 0) {
    return undefined;
  }
  return Math.floor((day.operatedFlightIds.length / day.scheduledFlights) * 100);
};
