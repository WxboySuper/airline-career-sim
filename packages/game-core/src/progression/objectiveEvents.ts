import type { CareerObjective, ObjectiveId, SaveGame } from "@airline-career-sim/shared";

import { applyObjectiveUnlocks } from "./unlocks";
import {
  activateObjective,
  fail,
  findObjective,
  findProgress,
  getNextObjectiveIds,
  replaceProgress,
  succeed,
  trackObjective,
  withRequirementDefaults,
  type ObjectiveTransitionResult
} from "./objectives";

/** Requirement kinds that objective events can record progress for. */
export type ObjectiveRequirementType = CareerObjective["requirements"][number]["type"];

/** Prefix used for the persisted flag that records an objective's reward claim. */
const CLAIM_FLAG_PREFIX = "objective-reward-claimed:";

/**
 * Checks whether an objective's reward has already been claimed.
 *
 * @param save - Save state to inspect.
 * @param objectiveId - Objective whose reward claim is checked.
 * @returns True when the claim flag is present on the objective state.
 */
export const isObjectiveRewardClaimed = (save: SaveGame, objectiveId: ObjectiveId): boolean =>
  save.objectiveState.storyFlags.includes(`${CLAIM_FLAG_PREFIX}${objectiveId}`);

/**
 * Records a real gameplay event as progress toward matching active objective requirements.
 * Only requirements whose type matches `requirementType` advance, each capped at its target
 * value (default one). Inactive objectives and requirements of other types are untouched.
 * The function never completes objectives, applies rewards, or activates successors.
 *
 * @param save - Current save state. It is not mutated.
 * @param requirementType - Requirement type produced by the gameplay event.
 * @param amount - Nonnegative integer progress amount to add.
 * @returns Structured success with an updated save, or the first inconsistent-state failure.
 */
export const recordObjectiveRequirementProgress = (
  save: SaveGame,
  requirementType: ObjectiveRequirementType,
  amount = 1
): ObjectiveTransitionResult<SaveGame> => {
  if (!Number.isInteger(amount) || amount < 0) {
    return fail("invalid-progress-amount");
  }
  if (amount === 0) return succeed(save);

  let currentSave = save;
  for (const objectiveId of new Set(save.objectiveState.activeObjectiveIds)) {
    const objective = findObjective(currentSave, objectiveId);
    if (!objective) return fail("objective-not-found");
    const progress = findProgress(currentSave, objectiveId);
    if (!progress) return fail("objective-progress-missing");
    if (progress.status !== "active") return fail("objective-not-active");

    const matchingRequirements = objective.requirements.filter(
      (requirement) => requirement.type === requirementType
    );
    if (matchingRequirements.length === 0) continue;

    const requirementProgress = withRequirementDefaults(objective, progress.requirementProgress);
    for (const requirement of matchingRequirements) {
      const targetValue = requirement.targetValue ?? 1;
      requirementProgress[requirement.id] = Math.min(
        targetValue,
        requirementProgress[requirement.id] + amount
      );
    }
    currentSave = replaceProgress(currentSave, { ...progress, requirementProgress });
  }
  return succeed(currentSave);
};

/**
 * Claims a completed objective's reward: applies its declared feature unlocks, activates and
 * tracks the first available successor objective, and records a persisted claim flag.
 * Claiming is idempotent, so a second claim returns the save unchanged.
 *
 * @param save - Current save state. It is not mutated.
 * @param objectiveId - Completed objective whose reward is claimed.
 * @returns Structured success with the updated save, or a stable failure code.
 */
export const claimObjectiveReward = (
  save: SaveGame,
  objectiveId: ObjectiveId
): ObjectiveTransitionResult<SaveGame> => {
  const objective = findObjective(save, objectiveId);
  if (!objective) return fail("objective-not-found");
  const progress = findProgress(save, objectiveId);
  if (!progress) return fail("objective-progress-missing");
  if (progress.status !== "complete") return fail("objective-not-complete");
  if (isObjectiveRewardClaimed(save, objectiveId)) return succeed(save);

  const unlocked = applyObjectiveUnlocks(save, objective);
  if (!unlocked.ok) return fail("unknown-unlock");
  let currentSave = unlocked.value;

  const nextObjectiveId = getNextObjectiveIds(objective).find(
    (candidateId) => findProgress(currentSave, candidateId)?.status === "available"
  );
  if (nextObjectiveId) {
    const activated = activateObjective(currentSave, nextObjectiveId);
    if (!activated.ok) return activated;
    currentSave = activated.value;
    const tracked = trackObjective(currentSave, nextObjectiveId);
    if (!tracked.ok) return tracked;
    currentSave = tracked.value;
  }

  const claimFlag = `${CLAIM_FLAG_PREFIX}${objectiveId}`;
  return succeed({
    ...currentSave,
    objectiveState: {
      ...currentSave.objectiveState,
      storyFlags: [...new Set([...currentSave.objectiveState.storyFlags, claimFlag])]
    }
  });
};
