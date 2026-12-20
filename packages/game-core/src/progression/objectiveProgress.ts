import type { CareerObjective, ObjectiveProgress, SaveGame } from "@airline-career-sim/shared";

import type { DailyOperationsReport } from "../simulation/dailyReport";
import type { ScheduledFlightOutcome } from "../simulation/types";
import {
  fail,
  findObjective,
  findProgress,
  replaceProgress,
  succeed,
  withRequirementDefaults,
  type ObjectiveTransitionResult
} from "./objectives";

/** Input describing the simulated operations used to update active objective progress. */
export type ManualOperationsObjectiveProgressInput =
  | {
      /** Flight outcomes from one or more simulated operating days. */
      flightOutcomes: readonly ScheduledFlightOutcome[];
      /** Optional daily operations report for the simulated operations. */
      dailyReport?: DailyOperationsReport;
    }
  | {
      /** Optional flight outcomes from one or more simulated operating days. */
      flightOutcomes?: readonly ScheduledFlightOutcome[];
      /** Daily operations report generated for a simulated operating day. */
      dailyReport: DailyOperationsReport;
    };

/** Counts for one operating day used to evaluate operational objective requirements. */
type OperatingDayCounts = {
  scheduledFlights: number;
  operatedFlights: number;
  cancelledFlights: number;
};

/** Aggregated operational facts applied to active objective requirements. */
type OperationsProgressSummary = {
  completedOperatingPeriods: number;
  cleanOperatingDays: number;
  currentCash: number;
};

/**
 * Groups flight outcomes by operating date and counts scheduled, operated, and cancelled flights.
 *
 * @param outcomes - Flight outcomes from one or more operating days.
 * @returns Per-date operating day counts keyed by operating date.
 */
const summarizeFlightOutcomes = (
  outcomes: readonly ScheduledFlightOutcome[]
): Map<string, OperatingDayCounts> => {
  const days = new Map<string, OperatingDayCounts>();
  for (const outcome of outcomes) {
    const counts = days.get(outcome.operatingDate) ?? {
      scheduledFlights: 0,
      operatedFlights: 0,
      cancelledFlights: 0
    };
    counts.scheduledFlights += 1;
    if (outcome.operated) {
      counts.operatedFlights += 1;
    } else {
      counts.cancelledFlights += 1;
    }
    days.set(outcome.operatingDate, counts);
  }
  return days;
};

/**
 * Counts operated and cancelled flights from a daily operations report.
 *
 * @param report - Daily operations report to summarize.
 * @returns Operating day counts for the report date.
 */
const summarizeDailyReport = (report: DailyOperationsReport): OperatingDayCounts => {
  let operatedFlights = 0;
  let cancelledFlights = 0;
  for (const flight of report.flights) {
    if (flight.status === "cancelled") {
      cancelledFlights += 1;
    } else {
      operatedFlights += 1;
    }
  }
  return {
    scheduledFlights: report.flights.length,
    operatedFlights,
    cancelledFlights
  };
};

/**
 * Collects operating day counts from flight outcomes and an optional daily report. Flight
 * outcomes take precedence when both sources describe the same operating date.
 *
 * @param input - Simulated operations supplied for the progress update.
 * @returns Per-date operating day counts.
 */
const collectOperatingDays = (
  input: ManualOperationsObjectiveProgressInput
): Map<string, OperatingDayCounts> => {
  const days = input.flightOutcomes
    ? summarizeFlightOutcomes(input.flightOutcomes)
    : new Map<string, OperatingDayCounts>();
  if (input.dailyReport && !days.has(input.dailyReport.date)) {
    days.set(input.dailyReport.date, summarizeDailyReport(input.dailyReport));
  }
  return days;
};

/**
 * Aggregates operating day counts into the facts used by operational requirements.
 *
 * @param days - Per-date operating day counts.
 * @param currentCash - Current cash balance after the simulated operations.
 * @returns Aggregated operational progress summary.
 */
const buildOperationsProgressSummary = (
  days: Map<string, OperatingDayCounts>,
  currentCash: number
): OperationsProgressSummary => {
  let completedOperatingPeriods = 0;
  let cleanOperatingDays = 0;
  for (const day of days.values()) {
    if (day.operatedFlights > 0) {
      completedOperatingPeriods += 1;
      if (day.cancelledFlights === 0) {
        cleanOperatingDays += 1;
      }
    }
  }
  return { completedOperatingPeriods, cleanOperatingDays, currentCash };
};

/**
 * Calculates the next value for one requirement based on the day's operations.
 *
 * @param requirement - Requirement definition being updated.
 * @param currentValue - Current requirement progress value.
 * @param summary - Aggregated operational progress summary.
 * @returns Next requirement progress value, capped at the requirement target.
 */
const nextRequirementValue = (
  requirement: CareerObjective["requirements"][number],
  currentValue: number,
  summary: OperationsProgressSummary
): number => {
  const targetValue = requirement.targetValue ?? 1;
  switch (requirement.type) {
    case "run-operating-period":
      return Math.min(targetValue, currentValue + summary.completedOperatingPeriods);
    case "maintain-reliability":
      return Math.min(targetValue, currentValue + summary.cleanOperatingDays);
    case "reach-cash-reserve":
      return summary.currentCash >= targetValue ? targetValue : 0;
    default:
      return currentValue;
  }
};

/**
 * Applies the operations summary to every requirement on an active objective.
 *
 * @param objective - Objective definition whose requirements are updated.
 * @param progress - Current progress record for the objective.
 * @param summary - Aggregated operational progress summary.
 * @returns Updated progress record with the objective still active.
 */
const applyOperationsProgressToObjective = (
  objective: CareerObjective,
  progress: ObjectiveProgress,
  summary: OperationsProgressSummary
): ObjectiveProgress => {
  const requirementProgress = withRequirementDefaults(objective, progress.requirementProgress);
  for (const requirement of objective.requirements) {
    const currentValue = requirementProgress[requirement.id];
    requirementProgress[requirement.id] = nextRequirementValue(requirement, currentValue, summary);
  }
  return { ...progress, requirementProgress };
};

/**
 * Updates requirement progress for active objectives from one day's simulated operations.
 * Operated operating days advance run-operating-period requirements, clean operating days with
 * no cancellations advance maintain-reliability requirements, and current cash at or above the
 * requirement target fulfills reach-cash-reserve requirements. Progress is capped at each
 * requirement target.
 *
 * The function is pure and never completes objectives, applies rewards or unlocks, or changes
 * non-active objectives. Call it once per simulated day; when both flight outcomes and a daily
 * report describe the same date, pass both in one input so the day is counted once.
 *
 * @param save - Current save state after operations and finances have been applied.
 * @param input - Flight outcomes and/or a daily operations report for the simulated operations.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const updateObjectiveProgressFromManualOperations = (
  save: SaveGame,
  input: ManualOperationsObjectiveProgressInput
): ObjectiveTransitionResult<SaveGame> => {
  const summary = buildOperationsProgressSummary(
    collectOperatingDays(input),
    save.financeState.currentCash
  );
  let currentSave = save;
  for (const objectiveId of new Set(save.objectiveState.activeObjectiveIds)) {
    const objective = findObjective(currentSave, objectiveId);
    if (!objective) {
      return fail("objective-not-found");
    }
    const progress = findProgress(currentSave, objectiveId);
    if (!progress) {
      return fail("objective-progress-missing");
    }
    if (progress.status !== "active") {
      return fail("objective-not-active");
    }
    currentSave = replaceProgress(
      currentSave,
      applyOperationsProgressToObjective(objective, progress, summary)
    );
  }
  return succeed(currentSave);
};

/**
 * Updates active objective progress from flight outcomes for one simulated operating day.
 *
 * @param save - Current save state after operations have been applied.
 * @param flightOutcomes - Flight outcomes from the simulated operating day.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const updateObjectiveProgressFromFlightOutcomes = (
  save: SaveGame,
  flightOutcomes: readonly ScheduledFlightOutcome[]
): ObjectiveTransitionResult<SaveGame> =>
  updateObjectiveProgressFromManualOperations(save, { flightOutcomes });

/**
 * Updates active objective progress from a daily operations report.
 *
 * @param save - Current save state after operations and finances have been applied.
 * @param dailyReport - Daily operations report from the simulated operating day.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const updateObjectiveProgressFromDailyReport = (
  save: SaveGame,
  dailyReport: DailyOperationsReport
): ObjectiveTransitionResult<SaveGame> =>
  updateObjectiveProgressFromManualOperations(save, { dailyReport });

/**
 * Marks a daily operations report as reviewed on active objectives that ask for a report review.
 * Call once for each distinct report. The function does not complete objectives or apply rewards.
 *
 * @param save - Current save state.
 * @param dailyReport - Report the player reviewed.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const markDailyOperationsReportReviewed = (
  save: SaveGame,
  dailyReport: DailyOperationsReport
): ObjectiveTransitionResult<SaveGame> => {
  if (dailyReport.flights.length === 0 && dailyReport.date.length === 0) {
    return fail("report-empty");
  }
  let currentSave = save;
  for (const objectiveId of new Set(save.objectiveState.activeObjectiveIds)) {
    const objective = findObjective(currentSave, objectiveId);
    if (!objective) return fail("objective-not-found");
    const progress = findProgress(currentSave, objectiveId);
    if (!progress) return fail("objective-progress-missing");
    if (progress.status !== "active") return fail("objective-not-active");
    const reviewRequirements = objective.requirements.filter(
      (requirement) => requirement.type === "review-report"
    );
    if (reviewRequirements.length === 0) continue;
    const requirementProgress = withRequirementDefaults(objective, progress.requirementProgress);
    for (const requirement of reviewRequirements) {
      const targetValue = requirement.targetValue ?? 1;
      requirementProgress[requirement.id] = Math.min(
        targetValue,
        requirementProgress[requirement.id] + 1
      );
    }
    currentSave = replaceProgress(currentSave, { ...progress, requirementProgress });
  }
  return succeed(currentSave);
};
