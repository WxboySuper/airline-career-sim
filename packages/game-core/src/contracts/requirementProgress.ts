import type { ContractRequirement, FlightId, RouteId, SaveGame } from "@airline-career-sim/shared";

import type { DailyOperationsReport } from "../simulation/dailyReport";
import type { ScheduledFlightOutcome } from "../simulation/types";

/** Operations facts for one operating day, used to advance contract requirements. */
export type ContractOperatingDay = {
  /** Operating date the facts describe. */
  date: string;
  /** Flights scheduled for the day, whether they operated or not. */
  scheduledFlights: number;
  /** IDs of the flights that operated. Cancelled flights are left out. */
  operatedFlightIds: FlightId[];
};

/**
 * Simulated operations used to advance active contract requirements.
 *
 * Pass flight outcomes, a daily report, or both. When both describe the same operating date,
 * flight outcomes win, so that day is counted once.
 */
export type ContractOperationsInput =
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

/** Everything a requirement needs to decide its next progress value. */
export type ContractOperationsContext = {
  /** Operating days in the input, one entry per date. */
  days: ContractOperatingDay[];
  /** Route each scheduled flight in the save belongs to, keyed by flight ID. */
  routeByFlightId: Map<FlightId, RouteId>;
};

/**
 * Groups flight outcomes by operating date.
 *
 * @param outcomes - Flight outcomes from one or more operating days.
 * @returns Operating days keyed by date.
 */
const summarizeFlightOutcomes = (
  outcomes: readonly ScheduledFlightOutcome[]
): Map<string, ContractOperatingDay> => {
  const days = new Map<string, ContractOperatingDay>();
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
 * Summarizes one daily operations report as an operating day.
 *
 * @param report - Daily operations report to summarize.
 * @returns Operating day facts for the report date.
 */
const summarizeDailyReport = (report: DailyOperationsReport): ContractOperatingDay => ({
  date: report.date,
  scheduledFlights: report.flights.length,
  operatedFlightIds: report.flights
    .filter((flight) => flight.status !== "cancelled")
    .map((flight) => flight.flightId)
});

/**
 * Collects operating days from flight outcomes and an optional daily report. A report is used
 * only when no flight outcome describes its date.
 *
 * @param input - Simulated operations supplied for the update.
 * @returns One operating day per date, in the order the dates were first seen.
 */
const collectOperatingDays = (input: ContractOperationsInput): ContractOperatingDay[] => {
  const days = summarizeFlightOutcomes(input.flightOutcomes ?? []);
  const report = input.dailyReport;
  if (report && !days.has(report.date)) {
    days.set(report.date, summarizeDailyReport(report));
  }
  return [...days.values()];
};

/**
 * Maps every scheduled flight in the save to its route.
 *
 * @param save - Save state holding the aircraft schedules.
 * @returns Route IDs keyed by flight ID.
 */
const indexRoutesByFlight = (save: SaveGame): Map<FlightId, RouteId> =>
  new Map<FlightId, RouteId>(
    save.schedules.flatMap((schedule) =>
      schedule.flights.map((flight): [FlightId, RouteId] => [flight.id, flight.routeId])
    )
  );

/**
 * Builds the operations facts that every active contract requirement reads.
 *
 * @param save - Save state holding the schedules used to resolve routes.
 * @param input - Simulated operations supplied for the update.
 * @returns The operating days and flight-to-route index for the update.
 */
export const buildContractOperationsContext = (
  save: SaveGame,
  input: ContractOperationsInput
): ContractOperationsContext => ({
  days: collectOperatingDays(input),
  routeByFlightId: indexRoutesByFlight(save)
});

/**
 * Counts operated flights across the day list, optionally limited to one route.
 *
 * @param context - Operations facts for the update.
 * @param routeId - Route to count, or undefined to count every operated flight.
 * @returns Number of operated flights that match.
 */
const countOperatedFlights = (context: ContractOperationsContext, routeId?: RouteId): number =>
  context.days.reduce(
    (total, day) =>
      total +
      day.operatedFlightIds.filter(
        (flightId) => routeId === undefined || context.routeByFlightId.get(flightId) === routeId
      ).length,
    0
  );

/**
 * Computes the share of scheduled flights that operated on one day, rounded down.
 *
 * Rounding down means a day at 79.9 percent reads as 79, so it does not meet an 80 threshold.
 *
 * @param day - Operating day with at least one scheduled flight.
 * @returns Whole percentage from 0 to 100.
 */
const operatedSharePercent = (day: ContractOperatingDay): number =>
  Math.floor((day.operatedFlightIds.length / day.scheduledFlights) * 100);

/**
 * Finds the lowest daily operated share among days that had scheduled flights.
 *
 * The lowest day is used so that one weak day in the input lowers the reading.
 *
 * @param context - Operations facts for the update.
 * @returns The lowest whole percentage, or undefined when no day had scheduled flights.
 */
const lowestOperatedShare = (context: ContractOperationsContext): number | undefined => {
  const shares = context.days
    .filter((day) => day.scheduledFlights > 0)
    .map((day) => operatedSharePercent(day));
  return shares.length === 0 ? undefined : Math.min(...shares);
};

/**
 * Adds the day's operated flights on the requirement's route to an operate-route requirement.
 *
 * @param requirement - Operate-route requirement. Without a route ID it counts every route.
 * @param currentValue - Progress before this update.
 * @param context - Operations facts for the update.
 * @returns Progress after adding the operated flights, capped at the target.
 */
const advanceOperateRoute = (
  requirement: ContractRequirement,
  currentValue: number,
  context: ContractOperationsContext
): number => {
  const targetValue = requirement.targetValue ?? 1;
  const operated = countOperatedFlights(context, requirement.routeId);
  return Math.min(targetValue, currentValue + operated);
};

/**
 * Sets a maintain-reliability requirement to the lowest daily operated share, capped at target.
 *
 * Reliability is a percentage, so it is compared with the threshold directly and is never
 * counted as days. The value is replaced, not added, because the requirement asks for the
 * airline to stay at or above the threshold.
 *
 * @param requirement - Maintain-reliability requirement with a percentage target.
 * @param currentValue - Progress before this update. Kept when no day can be measured.
 * @param context - Operations facts for the update.
 * @returns The lowest operated share capped at the target, or the current value.
 */
const holdReliability = (
  requirement: ContractRequirement,
  currentValue: number,
  context: ContractOperationsContext
): number => {
  const lowestShare = lowestOperatedShare(context);
  if (requirement.targetValue === undefined || lowestShare === undefined) {
    return currentValue;
  }
  return Math.min(requirement.targetValue, lowestShare);
};

/**
 * Calculates the next progress value for one contract requirement.
 *
 * Requirement types that the simulated operations cannot measure yet are left alone. These are
 * carry-passengers (the operations inputs carry no passenger counts), aircraft-category, and
 * airport-access.
 *
 * @param requirement - Contract requirement being advanced.
 * @param currentValue - Progress before this update.
 * @param context - Operations facts for the update.
 * @returns The next progress value for the requirement.
 */
export const nextContractRequirementProgress = (
  requirement: ContractRequirement,
  currentValue: number,
  context: ContractOperationsContext
): number => {
  switch (requirement.type) {
    case "operate-route":
      return advanceOperateRoute(requirement, currentValue, context);
    case "maintain-reliability":
      return holdReliability(requirement, currentValue, context);
    default:
      return currentValue;
  }
};
