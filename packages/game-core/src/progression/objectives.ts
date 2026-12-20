import type {
  CareerObjective,
  ObjectiveId,
  ObjectiveProgress,
  ObjectiveProgressId,
  SaveGame
} from "@airline-career-sim/shared";

import { ACT_ONE_ID } from "@airline-career-sim/game-data";

/** Successful result of an Act 1 objective transition. */
export interface ObjectiveTransitionSuccess<TValue> {
  /** Indicates that the transition succeeded. */
  ok: true;
  /** Updated value produced by the transition. */
  value: TValue;
}

/** Stable machine-readable failure codes for Act 1 objective transitions. */
export type ObjectiveTransitionError =
  | "objective-not-found"
  | "objective-not-in-act-one"
  | "objective-progress-missing"
  | "objective-not-locked"
  | "objective-prerequisites-unmet"
  | "objective-not-available"
  | "objective-not-active"
  | "objective-requirements-unmet"
  | "report-empty";

/** Failed result of an Act 1 objective transition. */
export interface ObjectiveTransitionFailure {
  /** Indicates that the transition failed. */
  ok: false;
  /** Reason the transition was rejected. */
  error: ObjectiveTransitionError;
}

/** Result returned by an Act 1 objective transition. */
export type ObjectiveTransitionResult<TValue> =
  ObjectiveTransitionSuccess<TValue> | ObjectiveTransitionFailure;

/**
 * Wraps a value in a successful transition result.
 *
 * @param value - Value produced by the transition.
 * @returns Successful transition result.
 */
export const succeed = <TValue>(value: TValue): ObjectiveTransitionResult<TValue> => ({
  ok: true,
  value
});

/**
 * Creates a failed transition result for a stable error code.
 *
 * @param error - Machine-readable failure code.
 * @returns Failed transition result.
 */
export const fail = (error: ObjectiveTransitionError): ObjectiveTransitionFailure => ({
  ok: false,
  error
});

/**
 * Finds the objective definition with the requested ID.
 *
 * @param save - Save state to search.
 * @param objectiveId - Objective ID to find.
 * @returns The objective definition when present.
 */
export const findObjective = (save: SaveGame, objectiveId: ObjectiveId) =>
  save.objectives.find((objective) => objective.id === objectiveId);

/**
 * Finds the progress record for an objective.
 *
 * @param save - Save state to search.
 * @param objectiveId - Objective ID to find progress for.
 * @returns The progress record when present.
 */
export const findProgress = (save: SaveGame, objectiveId: ObjectiveId) =>
  save.objectiveProgress.find((progress) => progress.objectiveId === objectiveId);

/**
 * Resolves an Act 1 objective and its progress record, returning a failure
 * result when either is missing or the objective belongs to another act.
 *
 * @param save - Save state to inspect.
 * @param objectiveId - Objective ID to resolve.
 * @returns Resolved objective and progress or a failure result.
 */
const resolveActOneObjective = (
  save: SaveGame,
  objectiveId: ObjectiveId
):
  | { ok: true; value: { objective: CareerObjective; progress: ObjectiveProgress } }
  | ObjectiveTransitionFailure => {
  const objective = findObjective(save, objectiveId);
  if (!objective) {
    return fail("objective-not-found");
  }
  if (objective.actId !== ACT_ONE_ID) {
    return fail("objective-not-in-act-one");
  }
  const progress = findProgress(save, objectiveId);
  if (!progress) {
    return fail("objective-progress-missing");
  }
  return succeed({ objective, progress });
};

/**
 * Lists the objective IDs that an objective's rewards point to as next steps.
 *
 * @param objective - Completed objective definition.
 * @returns Deduplicated successor objective IDs.
 */
const getNextObjectiveIds = (objective: CareerObjective): ObjectiveId[] => {
  const nextIds = new Set<ObjectiveId>(objective.rewards.nextObjectiveIds);
  if (objective.nextObjectiveId) {
    nextIds.add(objective.nextObjectiveId);
  }
  return [...nextIds];
};

/**
 * Checks whether a completed objective points to the target objective.
 *
 * @param source - Objective definition that may unlock the target.
 * @param targetId - Objective ID being checked.
 * @returns True when the source lists the target as a next objective.
 */
const listsObjectiveAsNext = (source: CareerObjective, targetId: ObjectiveId) =>
  [source.nextObjectiveId, ...source.rewards.nextObjectiveIds].includes(targetId);

/**
 * Checks whether a completed Act 1 objective already unlocked the target.
 *
 * @param save - Save state containing completed objective IDs and definitions.
 * @param targetId - Objective ID being made available.
 * @returns True when a completed objective lists the target as its next step.
 */
const isUnlockedByCompletedObjective = (save: SaveGame, targetId: ObjectiveId) => {
  const completedIds = new Set(save.objectiveState.completedObjectiveIds);
  return save.objectives.some(
    (objective) => completedIds.has(objective.id) && listsObjectiveAsNext(objective, targetId)
  );
};

/**
 * Checks whether every requirement with progress tracking is satisfied.
 *
 * @param objective - Objective definition whose requirements are checked.
 * @param progress - Current progress record for the objective.
 * @returns True when each requirement meets its target value.
 */
const areRequirementsMet = (objective: CareerObjective, progress: ObjectiveProgress) =>
  objective.requirements.every((requirement) => {
    const targetValue = requirement.targetValue ?? 1;
    const currentValue = progress.requirementProgress[requirement.id] ?? 0;
    return currentValue >= targetValue;
  });

/**
 * Ensures every requirement has a numeric progress entry without dropping extras.
 *
 * @param objective - Objective definition whose requirements are initialized.
 * @param existing - Existing progress values to preserve.
 * @returns Requirement progress with missing keys defaulted to zero.
 */
export const withRequirementDefaults = (
  objective: CareerObjective,
  existing: Readonly<Record<string, number>>
) => {
  const requirementProgress: Record<string, number> = { ...existing };
  for (const requirement of objective.requirements) {
    if (requirementProgress[requirement.id] === undefined) {
      requirementProgress[requirement.id] = 0;
    }
  }
  return requirementProgress;
};

/**
 * Returns the tracked objective ID, preserving any existing selection and
 * falling back to the objective being activated when none is tracked.
 *
 * @param save - Save state containing tracked objective mirrors.
 * @param fallbackObjectiveId - Objective ID to track when none is set.
 * @returns Tracked objective ID to store in all mirrors.
 */
const resolveTrackedObjectiveId = (save: SaveGame, fallbackObjectiveId: ObjectiveId) =>
  save.objectiveState.trackedObjectiveId ??
  save.trackedObjectiveId ??
  save.airline.activeTrackedObjectiveId ??
  fallbackObjectiveId;

/**
 * Adds a progress record ID to a list while keeping IDs unique.
 *
 * @param ids - Existing progress record IDs.
 * @param progressId - Progress record ID to include.
 * @returns A new list containing the progress record ID once.
 */
const includeProgressId = (
  ids: readonly ObjectiveProgressId[],
  progressId: ObjectiveProgressId
): ObjectiveProgressId[] => [...new Set([...ids, progressId])];

/**
 * Replaces one objective progress record in the save.
 *
 * @param save - Save state containing the progress records.
 * @param updatedProgress - Replacement progress record.
 * @returns A new save with the updated progress collection.
 */
export const replaceProgress = (save: SaveGame, updatedProgress: ObjectiveProgress): SaveGame => ({
  ...save,
  objectiveProgress: save.objectiveProgress.map((progress) =>
    progress.id === updatedProgress.id ? updatedProgress : progress
  )
});

/**
 * Transitions a locked Act 1 objective to available when a completed objective
 * unlocks it. Does not activate the objective or apply rewards.
 *
 * @param save - Current save state.
 * @param objectiveId - Locked Act 1 objective to unlock.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const makeObjectiveAvailable = (
  save: SaveGame,
  objectiveId: ObjectiveId
): ObjectiveTransitionResult<SaveGame> => {
  const resolved = resolveActOneObjective(save, objectiveId);
  if (!resolved.ok) {
    return resolved;
  }
  const { objective, progress } = resolved.value;
  if (progress.status !== "locked") {
    return fail("objective-not-locked");
  }
  if (!isUnlockedByCompletedObjective(save, objective.id)) {
    return fail("objective-prerequisites-unmet");
  }
  const updatedSave = replaceProgress(save, { ...progress, status: "available" });
  return succeed(updatedSave);
};

/**
 * Transitions an available Act 1 objective to active and records its start
 * time. Sets the tracked objective only when no objective is already tracked.
 *
 * @param save - Current save state.
 * @param objectiveId - Available Act 1 objective to activate.
 * @param startedAt - Optional ISO timestamp; defaults to the save game time.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const activateObjective = (
  save: SaveGame,
  objectiveId: ObjectiveId,
  startedAt: string = save.currentGameTime
): ObjectiveTransitionResult<SaveGame> => {
  const resolved = resolveActOneObjective(save, objectiveId);
  if (!resolved.ok) {
    return resolved;
  }
  const { objective, progress } = resolved.value;
  if (progress.status !== "available") {
    return fail("objective-not-available");
  }

  const updatedProgress: ObjectiveProgress = {
    ...progress,
    status: "active",
    startedAt: progress.startedAt ?? startedAt,
    requirementProgress: withRequirementDefaults(objective, progress.requirementProgress)
  };
  const withProgress = replaceProgress(save, updatedProgress);
  const activeObjectiveIds = [
    ...new Set([...save.objectiveState.activeObjectiveIds, objective.id])
  ];
  const trackedObjectiveId = resolveTrackedObjectiveId(save, objective.id);

  return succeed({
    ...withProgress,
    trackedObjectiveId,
    objectiveState: {
      ...withProgress.objectiveState,
      activeObjectiveIds,
      objectiveProgressIds: includeProgressId(
        withProgress.objectiveState.objectiveProgressIds,
        progress.id
      ),
      trackedObjectiveId
    },
    airline: {
      ...withProgress.airline,
      activeTrackedObjectiveId: trackedObjectiveId,
      objectiveProgressIds: includeProgressId(
        withProgress.airline.objectiveProgressIds,
        progress.id
      )
    }
  });
};

/**
 * Marks locked successor objectives as available after completing an objective.
 *
 * @param save - Save state after the source objective was marked complete.
 * @param successorIds - Objective IDs referenced by the completed objective.
 * @returns Structured success with successors updated or the first failure.
 */
const makeSuccessorsAvailable = (
  save: SaveGame,
  successorIds: readonly ObjectiveId[]
): ObjectiveTransitionResult<SaveGame> => {
  let currentSave = save;
  for (const successorId of successorIds) {
    const progress = findProgress(currentSave, successorId);
    if (!progress) {
      return fail("objective-progress-missing");
    }
    if (progress.status !== "locked") {
      continue;
    }
    const availability = makeObjectiveAvailable(currentSave, successorId);
    if (!availability.ok) {
      return availability;
    }
    currentSave = availability.value;
  }
  return succeed(currentSave);
};

/**
 * Transitions an active Act 1 objective to complete when its requirements are
 * met and makes its locked successor objectives available. Does not apply
 * feature unlocks, rewards, or tracked objective handoff.
 *
 * @param save - Current save state.
 * @param objectiveId - Active Act 1 objective to complete.
 * @param completedAt - Optional ISO timestamp; defaults to the save game time.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const completeObjective = (
  save: SaveGame,
  objectiveId: ObjectiveId,
  completedAt: string = save.currentGameTime
): ObjectiveTransitionResult<SaveGame> => {
  const resolved = resolveActOneObjective(save, objectiveId);
  if (!resolved.ok) {
    return resolved;
  }
  const { objective, progress } = resolved.value;
  if (progress.status !== "active") {
    return fail("objective-not-active");
  }
  if (!areRequirementsMet(objective, progress)) {
    return fail("objective-requirements-unmet");
  }

  const updatedProgress: ObjectiveProgress = {
    ...progress,
    status: "complete",
    startedAt: progress.startedAt ?? completedAt,
    completedAt
  };
  const withProgress = replaceProgress(save, updatedProgress);
  const completedObjectiveIds = [
    ...new Set([...withProgress.objectiveState.completedObjectiveIds, objective.id])
  ];
  const withCompletedState: SaveGame = {
    ...withProgress,
    objectiveState: {
      ...withProgress.objectiveState,
      activeObjectiveIds: withProgress.objectiveState.activeObjectiveIds.filter(
        (activeId) => activeId !== objective.id
      ),
      completedObjectiveIds
    }
  };

  return makeSuccessorsAvailable(withCompletedState, getNextObjectiveIds(objective));
};
