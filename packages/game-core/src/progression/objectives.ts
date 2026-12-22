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
  | "objective-not-trackable"
  | "objective-requirements-unmet"
  | "objective-not-complete"
  | "unknown-unlock"
  | "invalid-progress-amount"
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
export const getNextObjectiveIds = (objective: CareerObjective): ObjectiveId[] => {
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
 * Reads the currently tracked objective ID from the three mirrored save fields.
 * Mirrors take precedence in objective state, save root, then airline order.
 *
 * @param save - Save state containing tracked objective mirrors.
 * @returns Tracked objective ID when any mirror is set.
 */
const getTrackedObjectiveId = (save: SaveGame): ObjectiveId | undefined =>
  save.objectiveState.trackedObjectiveId ??
  save.trackedObjectiveId ??
  save.airline.activeTrackedObjectiveId;

/**
 * Returns the tracked objective ID, preserving any existing selection and
 * falling back to the objective being activated when none is tracked.
 *
 * @param save - Save state containing tracked objective mirrors.
 * @param fallbackObjectiveId - Objective ID to track when none is set.
 * @returns Tracked objective ID to store in all mirrors.
 */
const resolveTrackedObjectiveId = (save: SaveGame, fallbackObjectiveId: ObjectiveId) =>
  getTrackedObjectiveId(save) ?? fallbackObjectiveId;

/**
 * Returns a new save with the tracked objective ID stored consistently in all
 * three mirrors, or cleared from every mirror when undefined.
 *
 * @param save - Save state to update.
 * @param trackedObjectiveId - Objective ID to track, or undefined to clear tracking.
 * @returns A new save with all tracked objective mirrors updated.
 */
const withTrackedObjective = (
  save: SaveGame,
  trackedObjectiveId: ObjectiveId | undefined
): SaveGame => ({
  ...save,
  trackedObjectiveId,
  objectiveState: {
    ...save.objectiveState,
    trackedObjectiveId
  },
  airline: {
    ...save.airline,
    activeTrackedObjectiveId: trackedObjectiveId
  }
});

/**
 * Checks whether an objective exists, is marked trackable, and is active.
 *
 * @param save - Save state to inspect.
 * @param objectiveId - Objective ID to check.
 * @returns True when the objective is active and trackable.
 */
const isActiveTrackableObjective = (save: SaveGame, objectiveId: ObjectiveId): boolean => {
  const objective = findObjective(save, objectiveId);
  if (!objective || !objective.trackable) {
    return false;
  }
  const progress = findProgress(save, objectiveId);
  return progress?.status === "active";
};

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
  const withObjectiveLinks: SaveGame = {
    ...withProgress,
    objectiveState: {
      ...withProgress.objectiveState,
      activeObjectiveIds,
      objectiveProgressIds: includeProgressId(
        withProgress.objectiveState.objectiveProgressIds,
        progress.id
      )
    },
    airline: {
      ...withProgress.airline,
      objectiveProgressIds: includeProgressId(
        withProgress.airline.objectiveProgressIds,
        progress.id
      )
    }
  };

  return succeed(withTrackedObjective(withObjectiveLinks, trackedObjectiveId));
};

/**
 * Selects an active trackable Act 1 objective as the tracked objective and
 * stores its ID consistently in all three tracked objective mirrors. Tracking
 * a different objective replaces the previous selection; tracking the current
 * objective again is allowed and repairs inconsistent mirrors.
 *
 * @param save - Current save state.
 * @param objectiveId - Active trackable Act 1 objective to track.
 * @returns Structured success with an updated save or a stable failure code.
 */
export const trackObjective = (
  save: SaveGame,
  objectiveId: ObjectiveId
): ObjectiveTransitionResult<SaveGame> => {
  const resolved = resolveActOneObjective(save, objectiveId);
  if (!resolved.ok) {
    return resolved;
  }
  const { objective, progress } = resolved.value;
  if (!objective.trackable) {
    return fail("objective-not-trackable");
  }
  if (progress.status !== "active") {
    return fail("objective-not-active");
  }
  return succeed(withTrackedObjective(save, objective.id));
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
 * Finds the first candidate objective ID that refers to an active trackable
 * objective.
 *
 * @param save - Save state to inspect.
 * @param candidateIds - Ordered objective IDs to check.
 * @returns The first active trackable objective ID, or undefined when none match.
 */
const findActiveTrackableObjectiveId = (
  save: SaveGame,
  candidateIds: readonly ObjectiveId[]
): ObjectiveId | undefined =>
  candidateIds.find((candidateId) => isActiveTrackableObjective(save, candidateId));

/**
 * Resolves the objective to track after the tracked objective completes.
 * Prefers the completed objective's active trackable successors before falling
 * back to the remaining active trackable objectives.
 *
 * @param save - Save state after the completed objective left the active list.
 * @param completedObjective - Objective that just completed.
 * @returns Objective ID to track next, or undefined when no candidate remains.
 */
const resolveHandoffTrackedObjectiveId = (
  save: SaveGame,
  completedObjective: CareerObjective
): ObjectiveId | undefined =>
  findActiveTrackableObjectiveId(save, [
    ...getNextObjectiveIds(completedObjective),
    ...save.objectiveState.activeObjectiveIds
  ]);

/**
 * Hands off tracking when the completed objective was the tracked objective.
 * Selects the next active trackable objective, preferring the completed
 * objective's successor, and clears all tracked mirrors when none remains.
 *
 * @param save - Save state after the completion transition and successor updates.
 * @param completedObjective - Objective that just completed.
 * @returns Save state with tracked objective mirrors handed off or cleared.
 */
const handOffTrackedObjectiveAfterCompletion = (
  save: SaveGame,
  completedObjective: CareerObjective
): SaveGame => {
  if (getTrackedObjectiveId(save) !== completedObjective.id) {
    return save;
  }
  return withTrackedObjective(save, resolveHandoffTrackedObjectiveId(save, completedObjective));
};

/**
 * Transitions an active Act 1 objective to complete when its requirements are
 * met and makes its locked successor objectives available. When the completed
 * objective was tracked, hands tracking off to the next active trackable
 * objective, preferring a successor, or clears tracking when none remains.
 * Does not apply feature unlocks or rewards.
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

  const withSuccessors = makeSuccessorsAvailable(
    withCompletedState,
    getNextObjectiveIds(objective)
  );
  if (!withSuccessors.ok) {
    return withSuccessors;
  }
  return succeed(handOffTrackedObjectiveAfterCompletion(withSuccessors.value, objective));
};
