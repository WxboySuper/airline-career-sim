import type { SaveGame } from "@airline-career-sim/shared";

import { AIRCRAFT_LOW_CONDITION_THRESHOLD } from "../simulation/aircraftReadiness";
import type { DailyOperationsReport } from "../simulation/dailyReport";

/**
 * Cash at or below this amount stops catch-up. Placeholder value: the docs name an emergency cash
 * threshold but do not give a number, so the emergency line is zero until difficulty tuning sets it.
 */
export const CATCH_UP_EMERGENCY_CASH_THRESHOLD = 0;

/**
 * Aircraft condition at or below this value (0 to 100 scale) stops catch-up. Reuses the same
 * critical condition line as aircraft readiness warnings.
 */
export const CATCH_UP_CRITICAL_CONDITION = AIRCRAFT_LOW_CONDITION_THRESHOLD;

/**
 * Structured reasons catch-up stops before using all of its converted time. A rule reason means a
 * blocking event appeared on the day it names. `catch-up-cap-reached` means the pace cap ran out.
 */
export type CatchUpStopReason =
  | "cash-below-emergency-threshold"
  | "aircraft-grounded"
  | "maintenance-blocks-service"
  | "schedule-invalid"
  | "aircraft-condition-critical"
  | "catch-up-cap-reached";

/** A blocking-event rule: a reason plus a pure check over the save and one day's report. */
type CatchUpStopRule = {
  reason: Exclude<CatchUpStopReason, "catch-up-cap-reached">;
  fires: (save: SaveGame, dayReport: DailyOperationsReport) => boolean;
};

/**
 * Checks whether the save's cash has reached the emergency line.
 *
 * @param save - The save after the day has run.
 * @returns True when financial cash is at or below the emergency threshold.
 */
const isCashAtEmergencyLevel = (save: SaveGame): boolean =>
  save.financeState.currentCash <= CATCH_UP_EMERGENCY_CASH_THRESHOLD;

/**
 * Checks whether any aircraft in the fleet is grounded.
 *
 * @param save - The save after the day has run.
 * @returns True when at least one aircraft has the grounded maintenance status.
 */
const hasGroundedAircraft = (save: SaveGame): boolean =>
  save.aircraft.some((aircraft) => aircraft.maintenanceStatus === "grounded");

/**
 * Checks whether the day ended with a flight cancelled because its aircraft was unavailable.
 * Unavailable covers aircraft in maintenance and grounded aircraft, so this is the service block.
 *
 * @param dayReport - The report for the day that just ran.
 * @returns True when a flight was cancelled for aircraft unavailability.
 */
const hasMaintenanceBlockedService = (dayReport: DailyOperationsReport): boolean =>
  dayReport.flights.some((flight) => flight.cancellationReason === "aircraft-unavailable");

/**
 * Checks whether the day ended with a flight cancelled because operations were not ready, which
 * means a route or schedule is no longer valid to run.
 *
 * @param dayReport - The report for the day that just ran.
 * @returns True when a flight was cancelled because operations were not ready.
 */
const hasInvalidSchedule = (dayReport: DailyOperationsReport): boolean =>
  dayReport.flights.some((flight) => flight.cancellationReason === "operations-not-ready");

/**
 * Checks whether any aircraft has condition at or below the critical line.
 *
 * @param save - The save after the day has run.
 * @returns True when at least one aircraft is in critical condition.
 */
const hasCriticalCondition = (save: SaveGame): boolean =>
  save.aircraft.some((aircraft) => aircraft.condition <= CATCH_UP_CRITICAL_CONDITION);

/**
 * Blocking-event rules in priority order. When several fire on the same day, the first one in
 * this list is the reported reason, so the most severe problem is always named.
 */
const CATCH_UP_STOP_RULES: readonly CatchUpStopRule[] = [
  { reason: "cash-below-emergency-threshold", fires: (save) => isCashAtEmergencyLevel(save) },
  { reason: "aircraft-grounded", fires: (save) => hasGroundedAircraft(save) },
  {
    reason: "maintenance-blocks-service",
    fires: (_save, report) => hasMaintenanceBlockedService(report)
  },
  { reason: "schedule-invalid", fires: (_save, report) => hasInvalidSchedule(report) },
  { reason: "aircraft-condition-critical", fires: (save) => hasCriticalCondition(save) }
];

/**
 * Evaluates the catch-up blocking rules after one simulated operating day. The check is pure: it
 * reads the save as it stands after the day and that day's report, and changes nothing. It does
 * not check the pace cap, which depends on the whole run and is handled by the caller.
 *
 * @param save - The save after the operating day has been applied.
 * @param dayReport - The report produced by that operating day.
 * @returns The highest-priority stop reason that fires, or null when the day is clear to continue.
 */
export const evaluateCatchUpStop = (
  save: SaveGame,
  dayReport: DailyOperationsReport
): Exclude<CatchUpStopReason, "catch-up-cap-reached"> | null => {
  const rule = CATCH_UP_STOP_RULES.find((candidate) => candidate.fires(save, dayReport));
  return rule ? rule.reason : null;
};
