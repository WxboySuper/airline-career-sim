import {
  ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID,
  ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID,
  firstRegionalPartner
} from "@airline-career-sim/game-data";
import type {
  FeatureUnlockId,
  ObjectiveId,
  ObjectiveProgress,
  SaveGame
} from "@airline-career-sim/shared";

import { replaceProgress } from "./objectives";
import { isFeatureUnlocked } from "./unlocks";

/** Objective ID of the Act 3 partner trigger, re-exported for callers that gate the offer flow. */
export const REGIONAL_PARTNER_TRIGGER_OBJECTIVE_ID =
  ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID as ObjectiveId;

/** Feature unlock granted by the Act 2 Recurring Contracts stub. Required for the trigger. */
export const REGIONAL_PARTNER_RECURRING_CONTRACTS_UNLOCK_ID =
  "unlock:recurring-contracts" as FeatureUnlockId;

/**
 * Minimum airline reliability before a regional partner will consider an offer.
 *
 * ASSUMPTION: this value is a placeholder that mirrors the Scheduled Commuter certification target
 * until the Act 3 design pass sets the real gate. Change it there, not in the check logic.
 */
export const REGIONAL_PARTNER_RELIABILITY_TARGET = 85;

/** Machine-readable identifier for one partner trigger readiness gate. */
export type RegionalPartnerReadinessCheckId =
  "act-two-complete" | "recurring-contracts-unlocked" | "reliability-target";

/** One partner trigger readiness gate with its current state and what remains to do. */
export interface RegionalPartnerReadinessCheck {
  /** Stable gate identifier. */
  id: RegionalPartnerReadinessCheckId;
  /** Whether the gate is satisfied. */
  met: boolean;
  /** Human-readable gate being checked. */
  requirement: string;
  /** Actionable explanation: what remains when unmet, or a confirmation when met. */
  reason: string;
  /** Measured value when the gate is numeric. */
  currentValue?: number;
  /** Required target value when the gate is numeric. */
  targetValue?: number;
}

/** Structured readiness evaluation for the Act 3 partner trigger. */
export interface RegionalPartnerReadiness {
  /** True only when every gate is met. */
  ready: boolean;
  /** Every gate in display order. */
  checks: RegionalPartnerReadinessCheck[];
  /** Gates that are not yet met. Each carries an actionable reason. */
  unmetChecks: RegionalPartnerReadinessCheck[];
}

/** Stable failure codes for making the partner trigger objective available. */
export type RegionalPartnerTriggerError =
  | "partner-trigger-objective-missing"
  | "partner-trigger-progress-missing"
  | "partner-trigger-not-locked"
  | "partner-readiness-unmet";

/** Successful result of the partner trigger gate. */
export interface RegionalPartnerTriggerSuccess {
  /** Indicates that the trigger objective is available. */
  ok: true;
  /** Updated save and the readiness evaluation that allowed it. */
  value: {
    /** New save with the trigger objective available. Nothing is activated or rewarded. */
    save: SaveGame;
    /** Readiness evaluation used by the gate. */
    readiness: RegionalPartnerReadiness;
  };
}

/** Failed result of the partner trigger gate, with the readiness evaluation that explains it. */
export interface RegionalPartnerTriggerFailure {
  /** Indicates that the trigger objective was not made available. */
  ok: false;
  /** Stable reason the gate refused. */
  error: RegionalPartnerTriggerError;
  /** Readiness evaluation explaining unmet gates. */
  readiness: RegionalPartnerReadiness;
}

/** Result of asking the partner trigger gate to make its objective available. */
export type RegionalPartnerTriggerResult =
  RegionalPartnerTriggerSuccess | RegionalPartnerTriggerFailure;

/**
 * Evaluates whether the airline has reached the Act 3 partner trigger gates. Each gate reports
 * whether it is met and, in every case, a short reason that the UI or next implementer can show.
 *
 * The evaluation is pure. It never changes the save, activates or completes objectives, or
 * records any offer or story decision.
 *
 * @param save - Save state to evaluate.
 * @returns Structured readiness with every gate and the unmet gates.
 */
export const evaluateRegionalPartnerReadiness = (save: SaveGame): RegionalPartnerReadiness => {
  const checks = [
    evaluateActTwoCompleteCheck(save),
    evaluateRecurringContractsCheck(save),
    evaluateReliabilityCheck(save)
  ];
  const unmetChecks = checks.filter((check) => !check.met);
  return { ready: unmetChecks.length === 0, checks, unmetChecks };
};

/**
 * Makes the Act 3 partner trigger objective available once every readiness gate is met. This is
 * the only path that changes the trigger from locked to available. It does not activate the
 * objective, complete it, grant rewards, or record an offer. Calling it again while the trigger is
 * already available succeeds and returns the save unchanged.
 *
 * Nothing in the game calls this automatically. Reward claims and operations catch-up never reach
 * it, so the offer can only start from an explicit player-facing action.
 *
 * @param save - Save state to update. It is not mutated.
 * @returns Structured success with the updated save, or a failure with the readiness details.
 */
export const makeRegionalPartnerTriggerAvailable = (
  save: SaveGame
): RegionalPartnerTriggerResult => {
  const readiness = evaluateRegionalPartnerReadiness(save);
  const objectiveExists = save.objectives.some(
    (objective) => objective.id === REGIONAL_PARTNER_TRIGGER_OBJECTIVE_ID
  );
  if (!objectiveExists) {
    return { ok: false, error: "partner-trigger-objective-missing", readiness };
  }
  const progress = findTriggerProgress(save);
  if (!progress) {
    return { ok: false, error: "partner-trigger-progress-missing", readiness };
  }
  if (progress.status === "available") {
    return { ok: true, value: { save, readiness } };
  }
  if (progress.status !== "locked") {
    return { ok: false, error: "partner-trigger-not-locked", readiness };
  }
  if (!readiness.ready) {
    return { ok: false, error: "partner-readiness-unmet", readiness };
  }
  const available: ObjectiveProgress = { ...progress, status: "available" };
  return { ok: true, value: { save: replaceProgress(save, available), readiness } };
};

/**
 * Finds the progress record for the Act 3 partner trigger objective.
 *
 * @param save - Save state to inspect.
 * @returns The progress record when present.
 */
const findTriggerProgress = (save: SaveGame): ObjectiveProgress | undefined =>
  save.objectiveProgress.find(
    (progress) => progress.objectiveId === REGIONAL_PARTNER_TRIGGER_OBJECTIVE_ID
  );

/**
 * Gate: the Act 2 partner-attention objective is complete.
 *
 * @param save - Save state to inspect.
 * @returns Evaluated gate.
 */
const evaluateActTwoCompleteCheck = (save: SaveGame): RegionalPartnerReadinessCheck => {
  const progress = save.objectiveProgress.find(
    (item) => item.objectiveId === ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID
  );
  const met = progress?.status === "complete";
  return {
    id: "act-two-complete",
    met,
    requirement: "Complete Attract Partner Attention.",
    reason: met
      ? "Attract Partner Attention is complete."
      : `Complete Attract Partner Attention so ${firstRegionalPartner.shortName} has a reason to make an offer.`
  };
};

/**
 * Gate: the Recurring Contracts unlock is held.
 *
 * @param save - Save state to inspect.
 * @returns Evaluated gate.
 */
const evaluateRecurringContractsCheck = (save: SaveGame): RegionalPartnerReadinessCheck => {
  const met = isFeatureUnlocked(save, REGIONAL_PARTNER_RECURRING_CONTRACTS_UNLOCK_ID);
  return {
    id: "recurring-contracts-unlocked",
    met,
    requirement: "Hold the Recurring Contracts unlock.",
    reason: met
      ? "Recurring Contracts is unlocked."
      : "Earn the Recurring Contracts unlock by completing the Act 2 partner-attention chain."
  };
};

/**
 * Gate: airline reliability is at or above the partner reliability target.
 *
 * @param save - Save state to inspect.
 * @returns Evaluated gate.
 */
const evaluateReliabilityCheck = (save: SaveGame): RegionalPartnerReadinessCheck => {
  const currentValue = save.airline.reliability;
  const met = currentValue >= REGIONAL_PARTNER_RELIABILITY_TARGET;
  return {
    id: "reliability-target",
    met,
    requirement: `Keep airline reliability at or above ${REGIONAL_PARTNER_RELIABILITY_TARGET}.`,
    reason: met
      ? `Airline reliability is ${currentValue}.`
      : `Raise airline reliability to at least ${REGIONAL_PARTNER_RELIABILITY_TARGET} (current: ${currentValue}).`,
    currentValue,
    targetValue: REGIONAL_PARTNER_RELIABILITY_TARGET
  };
};
