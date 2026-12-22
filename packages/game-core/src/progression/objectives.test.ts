import { describe, expect, it } from "vitest";

import { aircraftTypes, startingAirportChoices } from "@airline-career-sim/game-data";
import {
  saveGameSchema,
  type ObjectiveId,
  type ObjectiveProgress,
  type SaveGame
} from "@airline-career-sim/shared";

import { createNewAirlineSave, validateSaveGameRelationships } from "../index";
import {
  activateObjective,
  completeObjective,
  makeObjectiveAvailable,
  trackObjective
} from "./objectives";

const OBJECTIVE_ONE = "objective:choose-first-route" as ObjectiveId;
const OBJECTIVE_TWO = "objective:build-first-schedule" as ObjectiveId;
const OBJECTIVE_THREE = "objective:run-first-operating-period" as ObjectiveId;

const baseOptions = {
  userId: "user:local-founder" as const,
  airlineName: "Cedar Valley Air",
  airlineCode: "CVA",
  founderName: "Local Founder",
  starterAirportId: startingAirportChoices[0]?.id,
  starterAircraftTypeId: aircraftTypes.find((aircraftType) => aircraftType.starterAircraft)?.id,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const,
  createdAt: "2026-05-04T08:00:00.000-05:00",
  currentGameTime: "2026-05-04T08:00:00.000-05:00"
};

/**
 * Creates a fresh Act 1 save for transition tests.
 *
 * @returns Validated bootstrap save.
 */
const createSave = () => createNewAirlineSave(baseOptions);

/**
 * Finds an objective's progress record in a save.
 *
 * @param save - Save state to search.
 * @param objectiveId - Objective ID to look up.
 * @returns The matching progress record.
 */
const getProgress = (save: SaveGame, objectiveId: ObjectiveId): ObjectiveProgress => {
  const progress = save.objectiveProgress.find((item) => item.objectiveId === objectiveId);
  if (!progress) {
    throw new Error(`Missing progress fixture for ${objectiveId}`);
  }
  return progress;
};

/**
 * Marks every requirement on an objective as satisfied at its target value.
 *
 * @param save - Save state to update.
 * @param objectiveId - Objective whose requirements are met.
 * @returns A new save with requirement progress filled in.
 */
const meetRequirements = (save: SaveGame, objectiveId: ObjectiveId): SaveGame => {
  const objective = save.objectives.find((item) => item.id === objectiveId);
  if (!objective) {
    throw new Error(`Missing objective fixture for ${objectiveId}`);
  }
  const requirementProgress = objective.requirements.reduce<Record<string, number>>(
    (result, requirement) => {
      result[requirement.id] = requirement.targetValue ?? 1;
      return result;
    },
    {}
  );
  return {
    ...save,
    objectiveProgress: save.objectiveProgress.map((progress) =>
      progress.objectiveId === objectiveId ? { ...progress, requirementProgress } : progress
    )
  };
};

/**
 * Replaces one objective progress record for a test fixture.
 *
 * @param save - Save state to update.
 * @param objectiveId - Objective whose progress record is replaced.
 * @param update - Partial progress fields to apply.
 * @returns A new save with the progress record updated.
 */
const updateProgress = (
  save: SaveGame,
  objectiveId: ObjectiveId,
  update: Partial<ObjectiveProgress>
): SaveGame => ({
  ...save,
  objectiveProgress: save.objectiveProgress.map((progress) =>
    progress.objectiveId === objectiveId ? { ...progress, ...update } : progress
  )
});

/**
 * Stores a tracked objective ID in all three mirrored save fields.
 *
 * @param save - Save state to update.
 * @param trackedObjectiveId - Objective ID to store, or undefined to clear.
 * @returns A new save with all tracked mirrors set.
 */
const withTrackedMirrors = (
  save: SaveGame,
  trackedObjectiveId: ObjectiveId | undefined
): SaveGame => ({
  ...save,
  trackedObjectiveId,
  objectiveState: { ...save.objectiveState, trackedObjectiveId },
  airline: { ...save.airline, activeTrackedObjectiveId: trackedObjectiveId }
});

/**
 * Creates a fresh save with additional objectives marked active.
 *
 * @param extraObjectiveIds - Objective IDs to mark active in addition to the first objective.
 * @returns Save fixture with the extra objectives active and listed.
 */
const createSaveWithActiveObjectives = (extraObjectiveIds: readonly ObjectiveId[]): SaveGame => {
  const save = createSave();
  return {
    ...save,
    objectiveProgress: save.objectiveProgress.map((progress) => {
      if (!extraObjectiveIds.includes(progress.objectiveId)) {
        return progress;
      }
      const activated: ObjectiveProgress = { ...progress, status: "active" };
      return activated;
    }),
    objectiveState: {
      ...save.objectiveState,
      activeObjectiveIds: [...save.objectiveState.activeObjectiveIds, ...extraObjectiveIds]
    }
  };
};

/**
 * Marks an objective definition as not trackable.
 *
 * @param save - Save state to update.
 * @param objectiveId - Objective whose trackable flag is cleared.
 * @returns A new save with the objective marked not trackable.
 */
const withObjectiveNotTrackable = (save: SaveGame, objectiveId: ObjectiveId): SaveGame => ({
  ...save,
  objectives: save.objectives.map((objective) =>
    objective.id === objectiveId ? { ...objective, trackable: false } : objective
  )
});

/**
 * Creates a save where objective one is complete and objective two can be made available.
 *
 * @returns Save fixture with a completed objective one.
 */
const createSaveWithFirstObjectiveComplete = (): SaveGame => {
  const save = meetRequirements(createSave(), OBJECTIVE_ONE);
  const completed = completeObjective(save, OBJECTIVE_ONE, "2026-05-04T09:00:00.000-05:00");
  if (!completed.ok) {
    throw new Error(`Fixture completion failed: ${completed.error}`);
  }
  return completed.value;
};

/**
 * Creates a save where objective two is available for activation tests.
 *
 * @returns Save fixture with objective two available and objective one complete.
 */
const createSaveWithSecondObjectiveAvailable = (): SaveGame => {
  const save = createSaveWithFirstObjectiveComplete();
  if (getProgress(save, OBJECTIVE_TWO).status === "available") {
    return save;
  }
  const available = makeObjectiveAvailable(save, OBJECTIVE_TWO);
  if (!available.ok) {
    throw new Error(`Fixture availability failed: ${available.error}`);
  }
  return available.value;
};

describe("Act 1 objective state transitions", () => {
  it("starts with the first objective active and later objectives locked", () => {
    const save = createSave();

    expect(getProgress(save, OBJECTIVE_ONE).status).toBe("active");
    expect(getProgress(save, OBJECTIVE_TWO).status).toBe("locked");
    expect(save.objectiveState.activeObjectiveIds).toEqual([OBJECTIVE_ONE]);
    expect(save.objectiveState.completedObjectiveIds).toEqual([]);
  });

  it("moves an objective from locked to available only after its prerequisite completes", () => {
    const save = createSave();

    const premature = makeObjectiveAvailable(save, OBJECTIVE_TWO);
    expect(premature).toEqual({ ok: false, error: "objective-prerequisites-unmet" });

    const completedSource = createSaveWithFirstObjectiveComplete();
    const progress = getProgress(completedSource, OBJECTIVE_TWO);
    expect(progress.status).toBe("available");
    expect(progress.startedAt).toBeUndefined();
    expect(getProgress(completedSource, OBJECTIVE_ONE).status).toBe("complete");
  });

  it("makes locked successors available without applying feature or financial rewards", () => {
    const save = meetRequirements(createSave(), OBJECTIVE_ONE);
    const result = completeObjective(save, OBJECTIVE_ONE, "2026-05-04T09:15:00.000-05:00");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const updated = result.value;
    const parsed = saveGameSchema.parse(updated);
    expect(validateSaveGameRelationships(parsed)).toEqual([]);
    expect(getProgress(updated, OBJECTIVE_ONE)).toMatchObject({
      status: "complete",
      startedAt: "2026-05-04T08:00:00.000-05:00",
      completedAt: "2026-05-04T09:15:00.000-05:00"
    });
    expect(getProgress(updated, OBJECTIVE_TWO).status).toBe("available");
    expect(updated.objectiveState.activeObjectiveIds).toEqual([]);
    expect(updated.objectiveState.completedObjectiveIds).toEqual([OBJECTIVE_ONE]);

    expect(updated.airline.featureUnlocks).toEqual(save.airline.featureUnlocks);
    expect(updated.featureUnlocks).toEqual(save.featureUnlocks);
    expect(updated.financeState).toEqual(save.financeState);
    expect(updated.airline.cash).toBe(save.airline.cash);
    expect(updated.airline.reputation).toBe(save.airline.reputation);
  });

  it("clears all tracked objective mirrors when the tracked objective completes with no active replacement", () => {
    const save = meetRequirements(createSave(), OBJECTIVE_ONE);
    const result = completeObjective(save, OBJECTIVE_ONE);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.objectiveState.trackedObjectiveId).toBeUndefined();
    expect(result.value.trackedObjectiveId).toBeUndefined();
    expect(result.value.airline.activeTrackedObjectiveId).toBeUndefined();
    expect(validateSaveGameRelationships(saveGameSchema.parse(result.value))).toEqual([]);
  });

  it("hands tracking off to an active successor before other active objectives", () => {
    const save = meetRequirements(
      createSaveWithActiveObjectives([OBJECTIVE_THREE, OBJECTIVE_TWO]),
      OBJECTIVE_ONE
    );
    const result = completeObjective(save, OBJECTIVE_ONE);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(getProgress(result.value, OBJECTIVE_TWO).status).toBe("active");
    expect(getProgress(result.value, OBJECTIVE_THREE).status).toBe("active");
    expect(validateSaveGameRelationships(saveGameSchema.parse(result.value))).toEqual([]);
  });

  it("falls back to another active trackable objective when the successor is not active or not trackable", () => {
    const activeWithoutSuccessor = meetRequirements(
      createSaveWithActiveObjectives([OBJECTIVE_THREE]),
      OBJECTIVE_ONE
    );
    const fallback = completeObjective(activeWithoutSuccessor, OBJECTIVE_ONE);

    expect(fallback.ok).toBe(true);
    if (!fallback.ok) {
      return;
    }
    expect(fallback.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(fallback.value.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(fallback.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_THREE);

    const untrackableSuccessor = withObjectiveNotTrackable(
      meetRequirements(
        createSaveWithActiveObjectives([OBJECTIVE_THREE, OBJECTIVE_TWO]),
        OBJECTIVE_ONE
      ),
      OBJECTIVE_TWO
    );
    const skipped = completeObjective(untrackableSuccessor, OBJECTIVE_ONE);
    expect(skipped.ok).toBe(true);
    if (!skipped.ok) {
      return;
    }
    expect(skipped.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(skipped.value.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(skipped.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_THREE);
  });

  it("preserves the tracked objective when a different objective completes", () => {
    const save = withTrackedMirrors(
      meetRequirements(createSaveWithActiveObjectives([OBJECTIVE_THREE]), OBJECTIVE_ONE),
      OBJECTIVE_THREE
    );
    const result = completeObjective(save, OBJECTIVE_ONE);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_THREE);
  });

  it("resolves inconsistent tracked mirrors on handoff and rewrites all three mirrors", () => {
    const base = meetRequirements(createSaveWithActiveObjectives([OBJECTIVE_THREE]), OBJECTIVE_ONE);
    const inconsistent: SaveGame = {
      ...base,
      trackedObjectiveId: OBJECTIVE_THREE,
      airline: { ...base.airline, activeTrackedObjectiveId: OBJECTIVE_THREE },
      objectiveState: { ...base.objectiveState, trackedObjectiveId: OBJECTIVE_ONE }
    };
    const result = completeObjective(inconsistent, OBJECTIVE_ONE);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_THREE);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_THREE);
  });

  it("activates an available objective and records when work started", () => {
    const save = createSaveWithSecondObjectiveAvailable();
    const result = activateObjective(save, OBJECTIVE_TWO, "2026-05-04T10:00:00.000-05:00");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const updated = result.value;
    expect(getProgress(updated, OBJECTIVE_TWO)).toMatchObject({
      status: "active",
      startedAt: "2026-05-04T10:00:00.000-05:00",
      completedAt: undefined
    });
    expect(updated.objectiveState.activeObjectiveIds).toEqual([OBJECTIVE_TWO]);
    expect(updated.objectiveState.completedObjectiveIds).toEqual([OBJECTIVE_ONE]);
    expect(validateSaveGameRelationships(saveGameSchema.parse(updated))).toEqual([]);
  });

  it("defaults activation time to the current game time and initializes missing requirements", () => {
    const save = createSaveWithSecondObjectiveAvailable();
    const availableWithMissingRequirement = updateProgress(save, OBJECTIVE_TWO, {
      requirementProgress: {}
    });

    const result = activateObjective(availableWithMissingRequirement, OBJECTIVE_TWO);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    const activated = getProgress(result.value, OBJECTIVE_TWO);
    expect(activated.startedAt).toBe(save.currentGameTime);
    expect(activated.requirementProgress).toEqual({ "schedule-one-round-trip": 0 });
  });

  it("preserves an existing tracked objective when another objective activates", () => {
    const save = withTrackedMirrors(createSaveWithSecondObjectiveAvailable(), OBJECTIVE_ONE);
    const result = activateObjective(save, OBJECTIVE_TWO);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_ONE);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_ONE);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_ONE);
  });

  it("keeps a started timestamp that is already present on the progress record", () => {
    const save = updateProgress(createSaveWithSecondObjectiveAvailable(), OBJECTIVE_TWO, {
      startedAt: "2026-05-04T08:05:00.000-05:00"
    });
    const result = activateObjective(save, OBJECTIVE_TWO, "2026-05-04T10:00:00.000-05:00");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(getProgress(result.value, OBJECTIVE_TWO).startedAt).toBe(
      "2026-05-04T08:05:00.000-05:00"
    );
  });

  it("falls back to the activated objective when no tracked objective exists", () => {
    const save = createSaveWithSecondObjectiveAvailable();
    const untracked: SaveGame = {
      ...save,
      trackedObjectiveId: undefined,
      airline: { ...save.airline, activeTrackedObjectiveId: undefined },
      objectiveState: { ...save.objectiveState, trackedObjectiveId: undefined }
    };

    const result = activateObjective(untracked, OBJECTIVE_TWO);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_TWO);
  });

  it("preserves a tracked objective stored on the save when objective state omits it", () => {
    const save = createSaveWithSecondObjectiveAvailable();
    const partiallyTracked: SaveGame = {
      ...save,
      trackedObjectiveId: OBJECTIVE_ONE,
      airline: { ...save.airline, activeTrackedObjectiveId: undefined },
      objectiveState: { ...save.objectiveState, trackedObjectiveId: undefined }
    };

    const result = activateObjective(partiallyTracked, OBJECTIVE_TWO);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_ONE);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_ONE);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_ONE);
  });

  it("preserves a tracked objective stored on the airline when other mirrors omit it", () => {
    const save = createSaveWithSecondObjectiveAvailable();
    const airlineTracked: SaveGame = {
      ...save,
      trackedObjectiveId: undefined,
      objectiveState: { ...save.objectiveState, trackedObjectiveId: undefined },
      airline: { ...save.airline, activeTrackedObjectiveId: OBJECTIVE_ONE }
    };

    const result = activateObjective(airlineTracked, OBJECTIVE_TWO);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_ONE);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_ONE);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_ONE);
  });

  it("tracks an active trackable objective and updates all three mirrors without changing progress", () => {
    const save = createSaveWithActiveObjectives([OBJECTIVE_TWO]);
    const result = trackObjective(save, OBJECTIVE_TWO);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.objectiveState.activeObjectiveIds).toEqual([OBJECTIVE_ONE, OBJECTIVE_TWO]);
    expect(result.value.objectiveProgress).toEqual(save.objectiveProgress);
    expect(validateSaveGameRelationships(saveGameSchema.parse(result.value))).toEqual([]);
  });

  it("allows re-tracking the current objective and repairs inconsistent mirrors", () => {
    const save = createSaveWithActiveObjectives([OBJECTIVE_TWO]);
    const inconsistent: SaveGame = {
      ...save,
      trackedObjectiveId: OBJECTIVE_TWO,
      airline: { ...save.airline, activeTrackedObjectiveId: undefined },
      objectiveState: { ...save.objectiveState, trackedObjectiveId: OBJECTIVE_ONE }
    };
    const result = trackObjective(inconsistent, OBJECTIVE_TWO);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(result.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_TWO);
  });

  it("rejects untrackable objectives and non-active objectives when tracking", () => {
    const activeUntrackable = withObjectiveNotTrackable(
      createSaveWithActiveObjectives([OBJECTIVE_TWO]),
      OBJECTIVE_TWO
    );
    expect(trackObjective(activeUntrackable, OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-not-trackable"
    });

    expect(trackObjective(createSave(), OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-not-active"
    });
    expect(trackObjective(createSaveWithSecondObjectiveAvailable(), OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-not-active"
    });
    expect(trackObjective(createSaveWithFirstObjectiveComplete(), OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-active"
    });
  });

  it("returns explicit errors for missing, non-Act-1, and progress-missing tracking targets", () => {
    const save = createSave();

    expect(trackObjective(save, "objective:missing" as ObjectiveId)).toEqual({
      ok: false,
      error: "objective-not-found"
    });

    const nonActOne: SaveGame = {
      ...save,
      objectives: save.objectives.map((objective) =>
        objective.id === OBJECTIVE_TWO ? { ...objective, actId: "act2" } : objective
      )
    };
    expect(trackObjective(nonActOne, OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-not-in-act-one"
    });

    const missingProgress: SaveGame = {
      ...save,
      objectiveProgress: save.objectiveProgress.filter(
        (progress) => progress.objectiveId !== OBJECTIVE_TWO
      )
    };
    expect(trackObjective(missingProgress, OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-progress-missing"
    });
  });

  it("completes an active objective only after its requirements are met", () => {
    const save = createSave();

    const premature = completeObjective(save, OBJECTIVE_ONE);
    expect(premature).toEqual({ ok: false, error: "objective-requirements-unmet" });

    const ready = meetRequirements(save, OBJECTIVE_ONE);
    expect(completeObjective(ready, OBJECTIVE_ONE).ok).toBe(true);
  });

  it("defaults requirement targets and progress when they are absent", () => {
    const save = createSave();
    const objective = save.objectives.find((item) => item.id === OBJECTIVE_ONE);
    if (!objective) {
      throw new Error("Missing objective one fixture.");
    }
    const requirement = objective.requirements[0];
    if (!requirement) {
      throw new Error("Missing objective one requirement fixture.");
    }
    const requirementsWithoutTarget = [{ ...requirement, targetValue: undefined }];
    const saveWithoutTarget: SaveGame = {
      ...save,
      objectives: save.objectives.map((item) =>
        item.id === OBJECTIVE_ONE ? { ...item, requirements: requirementsWithoutTarget } : item
      ),
      objectiveProgress: save.objectiveProgress.map((progress) =>
        progress.objectiveId === OBJECTIVE_ONE ? { ...progress, requirementProgress: {} } : progress
      )
    };

    expect(completeObjective(saveWithoutTarget, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-requirements-unmet"
    });

    const met = updateProgress(saveWithoutTarget, OBJECTIVE_ONE, {
      requirementProgress: { [requirement.id]: 1 }
    });
    expect(completeObjective(met, OBJECTIVE_ONE).ok).toBe(true);
  });

  it("defaults completion time to current game time and preserves an active start time or fills it", () => {
    const ready = meetRequirements(createSave(), OBJECTIVE_ONE);

    const defaultTimed = completeObjective(ready, OBJECTIVE_ONE);
    expect(defaultTimed.ok).toBe(true);
    if (!defaultTimed.ok) {
      return;
    }
    expect(getProgress(defaultTimed.value, OBJECTIVE_ONE).completedAt).toBe(ready.currentGameTime);

    const withoutStart = updateProgress(ready, OBJECTIVE_ONE, { startedAt: undefined });
    const filledStart = completeObjective(
      withoutStart,
      OBJECTIVE_ONE,
      "2026-05-04T11:00:00.000-05:00"
    );
    expect(filledStart.ok).toBe(true);
    if (!filledStart.ok) {
      return;
    }
    expect(getProgress(filledStart.value, OBJECTIVE_ONE).startedAt).toBe(
      "2026-05-04T11:00:00.000-05:00"
    );
  });

  it("leaves already progressed successors unchanged and fails on broken successor progress", () => {
    const ready = meetRequirements(createSave(), OBJECTIVE_ONE);
    const activeWithAvailableSuccessor = updateProgress(ready, OBJECTIVE_TWO, {
      status: "available"
    });

    const alreadyAvailable = completeObjective(activeWithAvailableSuccessor, OBJECTIVE_ONE);
    expect(alreadyAvailable.ok).toBe(true);
    if (alreadyAvailable.ok) {
      expect(getProgress(alreadyAvailable.value, OBJECTIVE_TWO).status).toBe("available");
    }

    const missingSuccessorProgress: SaveGame = {
      ...ready,
      objectiveProgress: ready.objectiveProgress.filter(
        (progress) => progress.objectiveId !== OBJECTIVE_TWO
      )
    };
    expect(completeObjective(missingSuccessorProgress, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-progress-missing"
    });

    const nonActOneSuccessor: SaveGame = {
      ...ready,
      objectives: ready.objectives.map((objective) =>
        objective.id === OBJECTIVE_TWO ? { ...objective, actId: "act2" } : objective
      )
    };
    expect(completeObjective(nonActOneSuccessor, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-in-act-one"
    });
  });

  it("progresses through the full Act 1 objective chain and stops after the final objective", () => {
    let save = createSave();
    const startingUnlocks = save.airline.featureUnlocks;
    const objectIds = save.objectives
      .filter((objective) => objective.actId === "act1")
      .map((objective) => objective.id);

    for (const objectiveId of objectIds) {
      let progress = getProgress(save, objectiveId);
      if (progress.status === "available") {
        const activation = activateObjective(save, objectiveId);
        expect(activation.ok).toBe(true);
        if (!activation.ok) {
          throw new Error(activation.error);
        }
        save = activation.value;
        progress = getProgress(save, objectiveId);
      }
      expect(progress.status).toBe("active");

      const completion = completeObjective(meetRequirements(save, objectiveId), objectiveId);
      expect(completion.ok).toBe(true);
      if (!completion.ok) {
        throw new Error(completion.error);
      }
      save = completion.value;
    }

    expect(save.objectiveState.completedObjectiveIds).toEqual(objectIds);
    expect(save.objectiveState.activeObjectiveIds).toEqual([]);
    const actOneProgress = save.objectiveProgress.filter((progress) =>
      objectIds.includes(progress.objectiveId)
    );
    expect(actOneProgress.every((progress) => progress.status === "complete")).toBe(true);
    const actTwoProgress = save.objectiveProgress.filter(
      (progress) => !objectIds.includes(progress.objectiveId)
    );
    expect(actTwoProgress.length).toBeGreaterThan(0);
    expect(actTwoProgress.every((progress) => progress.status === "locked")).toBe(true);
    expect(save.airline.featureUnlocks).toEqual(startingUnlocks);
    expect(validateSaveGameRelationships(saveGameSchema.parse(save))).toEqual([]);
  });

  it("returns explicit errors for missing, non-Act-1, and malformed objective targets", () => {
    const save = createSave();

    expect(makeObjectiveAvailable(save, "objective:missing" as ObjectiveId)).toEqual({
      ok: false,
      error: "objective-not-found"
    });

    const nonActOne: SaveGame = {
      ...save,
      objectives: save.objectives.map((objective) =>
        objective.id === OBJECTIVE_TWO ? { ...objective, actId: "act2" } : objective
      )
    };
    expect(activateObjective(nonActOne, OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-not-in-act-one"
    });

    const missingProgress: SaveGame = {
      ...save,
      objectiveProgress: save.objectiveProgress.filter(
        (progress) => progress.objectiveId !== OBJECTIVE_TWO
      )
    };
    expect(completeObjective(missingProgress, OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-progress-missing"
    });
  });

  it("rejects transitions from the wrong state", () => {
    const save = createSave();

    expect(makeObjectiveAvailable(save, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-locked"
    });
    expect(activateObjective(save, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-available"
    });
    expect(completeObjective(createSaveWithSecondObjectiveAvailable(), OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-not-active"
    });

    const completed = createSaveWithFirstObjectiveComplete();
    expect(activateObjective(completed, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-available"
    });
    expect(completeObjective(save, OBJECTIVE_TWO)).toEqual({
      ok: false,
      error: "objective-not-active"
    });
  });

  it("does not mutate the input save", () => {
    const save = meetRequirements(createSave(), OBJECTIVE_ONE);
    const snapshot = structuredClone(save);

    completeObjective(save, OBJECTIVE_ONE);

    expect(save).toEqual(snapshot);

    const trackingSave = createSaveWithActiveObjectives([OBJECTIVE_TWO]);
    const trackingSnapshot = structuredClone(trackingSave);
    trackObjective(trackingSave, OBJECTIVE_TWO);
    expect(trackingSave).toEqual(trackingSnapshot);
  });
});
