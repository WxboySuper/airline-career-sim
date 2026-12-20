import type { ContractRequirement, FlightId, RouteId, SaveGame } from "@airline-career-sim/shared";

import {
  calculateDailyReliabilityPercent,
  collectOperatingDays,
  resolveRequirementTarget,
  type OperatingDay,
  type OperatingDayInput
} from "../simulation/operatingDays";

/** Operations facts for one operating day, used to advance contract requirements. */
export type ContractOperatingDay = OperatingDay;

/**
 * Simulated operations used to advance active contract requirements.
 *
 * Pass flight outcomes, a daily report, or both. When both describe the same operating date,
 * flight outcomes win, so that day is counted once.
 */
export type ContractOperationsInput = OperatingDayInput;

/** Everything a requirement needs to decide its next progress value. */
export type ContractOperationsContext = {
  /** Operating days in the input, one entry per date. */
  days: ContractOperatingDay[];
  /** Route each scheduled flight in the save belongs to, keyed by flight ID. */
  routeByFlightId: Map<FlightId, RouteId>;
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
 * Finds the lowest daily reliability percentage among days that had scheduled flights.
 * Reliability comes from the shared operating-day calculation, rounded down.
 *
 * The lowest day is used so that one weak day in the input lowers the reading.
 *
 * @param context - Operations facts for the update.
 * @returns The lowest whole percentage, or undefined when no day had scheduled flights.
 */
const lowestDailyReliability = (context: ContractOperationsContext): number | undefined => {
  let lowest: number | undefined;
  for (const day of context.days) {
    const reliability = calculateDailyReliabilityPercent(day);
    if (reliability === undefined) {
      continue;
    }
    lowest = lowest === undefined ? reliability : Math.min(lowest, reliability);
  }
  return lowest;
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
  const targetValue = resolveRequirementTarget(requirement.targetValue);
  const operated = countOperatedFlights(context, requirement.routeId);
  return Math.min(targetValue, currentValue + operated);
};

/**
 * Sets a maintain-reliability requirement to the lowest daily reliability percentage,
 * capped at target. Reliability is the shared operated-share percentage rounded down.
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
  const lowestShare = lowestDailyReliability(context);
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
