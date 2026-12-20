import type { CareerObjective, ObjectiveProgress, SaveGame } from "@airline-career-sim/shared";

import type { DailyOperationsReport } from "../simulation/dailyReport";
import {
  calculateDailyReliabilityPercent,
  collectOperatingDays,
  resolveRequirementTarget,
  type OperatingDay,
  type OperatingDayInput
} from "../simulation/operatingDays";
import type { ScheduledFlightOutcome } from "../simulation/types";
import { COMMUTER_CERTIFICATION_RELIABILITY_TARGET } from "./commuterCertification";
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
export type ManualOperationsObjectiveProgressInput = OperatingDayInput;

/** Aggregated operational facts applied to active objective requirements. */
type OperationsProgressSummary = {
  completedOperatingPeriods: number;
  reliableOperatingDays: number;
  currentCash: number;
};

/**
 * Aggregates operating day facts into the counts used by operational requirements.
 * An operating day is reliable when its shared daily reliability percentage meets or exceeds
 * the commuter certification reliability target.
 *
 * @param days - Operating day facts from the simulated operations.
 * @param currentCash - Current cash balance after the simulated operations.
 * @returns Aggregated operational progress summary.
 */
const buildOperationsProgressSummary = (
  days: readonly OperatingDay[],
  currentCash: number
): OperationsProgressSummary => {
  let completedOperatingPeriods = 0;
  let reliableOperatingDays = 0;
  for (const day of days) {
    if (day.operatedFlightIds.length > 0) {
      completedOperatingPeriods += 1;
    }
    const reliability = calculateDailyReliabilityPercent(day);
    if (reliability !== undefined && reliability >= COMMUTER_CERTIFICATION_RELIABILITY_TARGET) {
      reliableOperatingDays += 1;
    }
  }
  return { completedOperatingPeriods, reliableOperatingDays, currentCash };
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
  const targetValue = resolveRequirementTarget(requirement.targetValue);
  switch (requirement.type) {
    case "run-operating-period":
      return Math.min(targetValue, currentValue + summary.completedOperatingPeriods);
    case "maintain-reliability":
      return Math.min(targetValue, currentValue + summary.reliableOperatingDays);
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
 * Updates requirement progress for active objectives from simulated operations. Operated
 * operating days advance run-operating-period requirements. Operating days whose shared daily
 * reliability percentage meets or exceeds the commuter certification reliability target advance
 * maintain-reliability requirements, and current cash at or above the requirement target
 * fulfills reach-cash-reserve requirements. Progress is capped at each requirement target.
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
