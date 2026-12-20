import type {
  CareerObjective,
  FeatureUnlockId,
  ObjectiveId,
  ObjectiveProgress,
  ObjectiveRequirement,
  SaveGame
} from "@airline-career-sim/shared";

import { isFeatureUnlocked } from "./unlocks";

/** Feature unlock that opens the Scheduled Commuter certification decision. */
export const COMMUTER_CERTIFICATION_PATH_UNLOCK_ID =
  "unlock:commuter-certification-path" as FeatureUnlockId;

/** Objective whose requirements prove the airline can apply for certification. */
export const COMMUTER_CERTIFICATION_RELIABILITY_OBJECTIVE_ID =
  "objective:prove-scheduled-reliability" as ObjectiveId;

/** Objective that represents applying for Scheduled Commuter status. */
export const COMMUTER_CERTIFICATION_DECISION_OBJECTIVE_ID =
  "objective:apply-for-scheduled-commuter-status" as ObjectiveId;

/** Minimum reliability score the airline must maintain before applying. */
export const COMMUTER_CERTIFICATION_RELIABILITY_TARGET = 85;

/** Story flag recorded when the player chooses to apply. */
export const COMMUTER_CERTIFICATION_APPLIED_FLAG = "commuter-certification:applied";

/** Story flag recorded when the player chooses to wait. */
export const COMMUTER_CERTIFICATION_WAITING_FLAG = "commuter-certification:waiting";

/** Stable major decision ID used to record the player's certification choice. */
export const COMMUTER_CERTIFICATION_DECISION_ID = "decision:commuter-certification";

/** Machine-readable identifier for one Scheduled Commuter readiness check. */
export type CommuterCertificationCheckId =
  "certification-path-unlocked" | "reliable-scheduled-days" | "reliability-target" | "cash-reserve";

/** Result of one Scheduled Commuter certification readiness check. */
export interface CommuterCertificationCheck {
  /** Stable check identifier. */
  id: CommuterCertificationCheckId;
  /** Whether the check is satisfied. */
  met: boolean;
  /** Human-readable requirement being checked. */
  requirement: string;
  /** Measured value when the check is numeric. */
  currentValue?: number;
  /** Required target value when the check is numeric. */
  targetValue?: number;
  /** Actionable explanation of what remains to be done when unmet. */
  reason?: string;
}

/** Unmet readiness check with a guaranteed actionable reason. */
export interface CommuterCertificationUnmetCheck {
  /** Stable check identifier. */
  id: CommuterCertificationCheckId;
  /** Human-readable requirement being checked. */
  requirement: string;
  /** Actionable explanation of what remains to be done. */
  reason: string;
  /** Measured value when the check is numeric. */
  currentValue?: number;
  /** Required target value when the check is numeric. */
  targetValue?: number;
}

/** Structured readiness evaluation for applying for Scheduled Commuter status. */
export interface CommuterCertificationReadiness {
  /** True only when every readiness check is met. */
  ready: boolean;
  /** Every readiness check in display order. */
  checks: CommuterCertificationCheck[];
  /** Checks that are not yet met, each with an actionable reason. */
  unmetChecks: CommuterCertificationUnmetCheck[];
}

/** Player-controlled Scheduled Commuter certification choice. */
export type CommuterCertificationDecisionChoice = "apply" | "wait";

/** Stable failure codes for recording a Scheduled Commuter certification choice. */
export type CommuterCertificationDecisionError =
  "certification-requirements-unmet" | "certification-already-applied";

/** Successful result of recording a Scheduled Commuter certification choice. */
export interface CommuterCertificationDecisionSuccess {
  /** Indicates that the choice was recorded. */
  ok: true;
  /** Updated save and the recorded choice details. */
  value: {
    /** New save with the player's choice recorded. No objective is completed. */
    save: SaveGame;
    /** Choice the player made. */
    decision: CommuterCertificationDecisionChoice;
    /** Timestamp stored on the decision record. */
    decidedAt: string;
    /** Readiness evaluation captured when the choice was recorded. */
    readiness: CommuterCertificationReadiness;
  };
}

/** Failed result of recording a Scheduled Commuter certification choice. */
export interface CommuterCertificationDecisionFailure {
  /** Indicates that the choice was rejected. */
  ok: false;
  /** Stable reason the choice was rejected. */
  error: CommuterCertificationDecisionError;
  /** Current readiness evaluation explaining unmet requirements. */
  readiness: CommuterCertificationReadiness;
}

/** Result of recording a player's Scheduled Commuter certification choice. */
export type CommuterCertificationDecisionResult =
  CommuterCertificationDecisionSuccess | CommuterCertificationDecisionFailure;

/** Internal readiness check that always carries an actionable reason. */
interface EvaluatedCheck {
  id: CommuterCertificationCheckId;
  met: boolean;
  requirement: string;
  currentValue?: number;
  targetValue?: number;
  reason: string;
}

/**
 * Builds an evaluated readiness check from its fields.
 *
 * @param check - Check properties including an actionable reason.
 * @returns Evaluated check ready for public or unmet output conversion.
 */
const buildCheck = (check: EvaluatedCheck): EvaluatedCheck => check;

/**
 * Converts an evaluated check into the public check shape, including a reason only when unmet.
 *
 * @param check - Evaluated readiness check.
 * @returns Public readiness check.
 */
const toPublicCheck = (check: EvaluatedCheck): CommuterCertificationCheck => {
  const publicCheck: CommuterCertificationCheck = {
    id: check.id,
    met: check.met,
    requirement: check.requirement
  };
  if (check.currentValue !== undefined) {
    publicCheck.currentValue = check.currentValue;
  }
  if (check.targetValue !== undefined) {
    publicCheck.targetValue = check.targetValue;
  }
  if (!check.met) {
    publicCheck.reason = check.reason;
  }
  return publicCheck;
};

/**
 * Converts an unmet evaluated check into the public unmet check shape.
 *
 * @param check - Unmet readiness check.
 * @returns Public unmet readiness check with its actionable reason.
 */
const toUnmetCheck = (check: EvaluatedCheck): CommuterCertificationUnmetCheck => {
  const unmet: CommuterCertificationUnmetCheck = {
    id: check.id,
    requirement: check.requirement,
    reason: check.reason
  };
  if (check.currentValue !== undefined) {
    unmet.currentValue = check.currentValue;
  }
  if (check.targetValue !== undefined) {
    unmet.targetValue = check.targetValue;
  }
  return unmet;
};

/**
 * Finds the scheduled reliability objective definition in a save.
 *
 * @param save - Save state to inspect.
 * @returns The reliability objective definition when present.
 */
const findReliabilityObjective = (save: SaveGame): CareerObjective | undefined =>
  save.objectives.find(
    (objective) => objective.id === COMMUTER_CERTIFICATION_RELIABILITY_OBJECTIVE_ID
  );

/**
 * Finds one requirement on an objective by its requirement type.
 *
 * @param objective - Objective definition to inspect.
 * @param type - Requirement type to find.
 * @returns The matching requirement when present.
 */
const findRequirementByType = (
  objective: CareerObjective | undefined,
  type: ObjectiveRequirement["type"]
): ObjectiveRequirement | undefined =>
  objective?.requirements.find((requirement) => requirement.type === type);

/**
 * Finds an objective's progress record in a save.
 *
 * @param save - Save state to inspect.
 * @param objectiveId - Objective ID to look up.
 * @returns The progress record when present.
 */
const findProgress = (save: SaveGame, objectiveId: ObjectiveId): ObjectiveProgress | undefined =>
  save.objectiveProgress.find((progress) => progress.objectiveId === objectiveId);

/**
 * Evaluates whether the commuter certification path feature unlock is present.
 *
 * @param save - Save state to inspect.
 * @returns Evaluated path unlock check.
 */
const evaluatePathUnlockCheck = (save: SaveGame): EvaluatedCheck =>
  buildCheck({
    id: "certification-path-unlocked",
    requirement: "Open the Scheduled Commuter certification path.",
    met: isFeatureUnlocked(save, COMMUTER_CERTIFICATION_PATH_UNLOCK_ID),
    reason:
      "Complete Prove Scheduled Reliability so the Scheduled Commuter certification path is open."
  });

/**
 * Evaluates the reliability day requirement on the Prove Scheduled Reliability objective.
 *
 * @param save - Save state to inspect.
 * @returns Evaluated reliable scheduled days check.
 */
const evaluateReliableDaysCheck = (save: SaveGame): EvaluatedCheck => {
  const requirement = findRequirementByType(findReliabilityObjective(save), "maintain-reliability");
  if (!requirement) {
    return buildCheck({
      id: "reliable-scheduled-days",
      requirement: "Operate reliable scheduled days.",
      met: false,
      reason:
        "The Prove Scheduled Reliability objective or its reliability requirement is missing from this save."
    });
  }
  const targetValue = requirement.targetValue ?? 1;
  const progress = findProgress(save, COMMUTER_CERTIFICATION_RELIABILITY_OBJECTIVE_ID);
  const currentValue = progress?.requirementProgress[requirement.id] ?? 0;
  return buildCheck({
    id: "reliable-scheduled-days",
    requirement: requirement.description,
    met: currentValue >= targetValue,
    currentValue,
    targetValue,
    reason: `Operate ${targetValue} reliable scheduled days before applying (current: ${currentValue} of ${targetValue}).`
  });
};

/**
 * Evaluates the airline reliability score against the reliability requirement threshold,
 * falling back to the certification target when the objective or threshold is missing.
 *
 * @param save - Save state to inspect.
 * @returns Evaluated reliability target check.
 */
const evaluateReliabilityTargetCheck = (save: SaveGame): EvaluatedCheck => {
  const requirement = findRequirementByType(findReliabilityObjective(save), "maintain-reliability");
  const currentValue = save.airline.reliability;
  const targetValue = requirement?.thresholdPercent ?? COMMUTER_CERTIFICATION_RELIABILITY_TARGET;
  return buildCheck({
    id: "reliability-target",
    requirement: `Maintain airline reliability at or above ${targetValue}.`,
    met: currentValue >= targetValue,
    currentValue,
    targetValue,
    reason: `Raise airline reliability to at least ${targetValue} before applying (current: ${currentValue}).`
  });
};

/**
 * Evaluates the cash reserve requirement on the Prove Scheduled Reliability objective.
 *
 * @param save - Save state to inspect.
 * @returns Evaluated cash reserve check.
 */
const evaluateCashReserveCheck = (save: SaveGame): EvaluatedCheck => {
  const requirement = findRequirementByType(findReliabilityObjective(save), "reach-cash-reserve");
  if (!requirement) {
    return buildCheck({
      id: "cash-reserve",
      requirement: "Keep enough cash on hand to qualify for commuter review.",
      met: false,
      reason:
        "The Prove Scheduled Reliability objective or its cash reserve requirement is missing from this save."
    });
  }
  const targetValue = requirement.targetValue ?? 1;
  const progress = findProgress(save, COMMUTER_CERTIFICATION_RELIABILITY_OBJECTIVE_ID);
  const recordedValue = progress?.requirementProgress[requirement.id] ?? 0;
  const currentCash = save.financeState.currentCash;
  const cashMet = currentCash >= targetValue;
  const reason = cashMet
    ? `Record the cash reserve requirement on Prove Scheduled Reliability before applying (recorded: ${recordedValue} of ${targetValue}).`
    : `Keep at least ${targetValue} in cash to qualify for commuter review (current cash: ${currentCash}).`;
  return buildCheck({
    id: "cash-reserve",
    requirement: requirement.description,
    met: cashMet && recordedValue >= targetValue,
    currentValue: currentCash,
    targetValue,
    reason
  });
};

/**
 * Evaluates whether the airline is ready to apply for Scheduled Commuter certification.
 *
 * The evaluation is pure and never records a decision, completes objectives, or advances
 * story state. Each unmet check includes an actionable reason, and the result is ready only
 * when every check passes.
 *
 * @param save - Save state to evaluate.
 * @returns Structured readiness result with all checks and unmet checks.
 */
export const evaluateCommuterCertificationReadiness = (
  save: SaveGame
): CommuterCertificationReadiness => {
  const evaluatedChecks: EvaluatedCheck[] = [
    evaluatePathUnlockCheck(save),
    evaluateReliableDaysCheck(save),
    evaluateReliabilityTargetCheck(save),
    evaluateCashReserveCheck(save)
  ];
  const checks = evaluatedChecks.map(toPublicCheck);
  const unmetChecks = evaluatedChecks.filter((check) => !check.met).map(toUnmetCheck);
  return {
    ready: unmetChecks.length === 0,
    checks,
    unmetChecks
  };
};

/**
 * Checks whether the player has already recorded a decision to apply for certification.
 *
 * @param save - Save state to inspect.
 * @returns True when the applied story flag is present.
 */
const hasAppliedForCommuterCertification = (save: SaveGame): boolean =>
  save.storyState.flags.includes(COMMUTER_CERTIFICATION_APPLIED_FLAG);

/**
 * Records a player's choice in story state without mutating the input save or objectives.
 *
 * @param save - Save state to copy and update.
 * @param decision - Player's certification choice.
 * @param decidedAt - ISO timestamp for the decision record.
 * @returns Updated save with the recorded choice.
 */
const applyDecisionToSave = (
  save: SaveGame,
  decision: CommuterCertificationDecisionChoice,
  decidedAt: string
): SaveGame => {
  const flags = save.storyState.flags.filter(
    (flag) =>
      flag !== COMMUTER_CERTIFICATION_APPLIED_FLAG && flag !== COMMUTER_CERTIFICATION_WAITING_FLAG
  );
  flags.push(
    decision === "apply" ? COMMUTER_CERTIFICATION_APPLIED_FLAG : COMMUTER_CERTIFICATION_WAITING_FLAG
  );
  const majorDecisions = save.storyState.majorDecisions.filter(
    (record) => record.id !== COMMUTER_CERTIFICATION_DECISION_ID
  );
  majorDecisions.push({
    id: COMMUTER_CERTIFICATION_DECISION_ID,
    label: "Scheduled Commuter certification application",
    decidedAt,
    notes:
      decision === "apply"
        ? "Player chose to apply for Scheduled Commuter certification."
        : "Player chose to wait and continue operating as a founder service."
  });
  return {
    ...save,
    storyState: {
      ...save.storyState,
      flags,
      majorDecisions
    }
  };
};

/**
 * Records the player's explicit choice to apply for or wait on Scheduled Commuter certification.
 *
 * Applying requires a ready evaluation and fails with explicit unmet checks otherwise. Waiting
 * is always allowed while the player continues operating. The function is pure, records only
 * the player's choice in story state, and never completes objectives, applies rewards, advances
 * the act, or changes simulation state. An application that is already recorded cannot be
 * replaced.
 *
 * @param save - Save state to evaluate and update.
 * @param decision - Player's explicit choice: apply or wait.
 * @param decidedAt - Optional ISO timestamp; defaults to the save game time.
 * @returns Structured success with the updated save or a stable failure with readiness details.
 */
export const recordCommuterCertificationDecision = (
  save: SaveGame,
  decision: CommuterCertificationDecisionChoice,
  decidedAt: string = save.currentGameTime
): CommuterCertificationDecisionResult => {
  const readiness = evaluateCommuterCertificationReadiness(save);
  if (hasAppliedForCommuterCertification(save)) {
    return { ok: false, error: "certification-already-applied", readiness };
  }
  if (decision === "apply" && !readiness.ready) {
    return { ok: false, error: "certification-requirements-unmet", readiness };
  }
  return {
    ok: true,
    value: {
      save: applyDecisionToSave(save, decision, decidedAt),
      decision,
      decidedAt,
      readiness
    }
  };
};
