import { describe, expect, it } from "vitest";

import { aircraftTypes, starterAirports } from "@airline-career-sim/game-data";
import type {
  FeatureUnlockId,
  ObjectiveId,
  ObjectiveProgress,
  SaveGame,
  UserId
} from "@airline-career-sim/shared";

import { createNewAirlineSave } from "../index";
import {
  claimObjectiveReward,
  isObjectiveRewardClaimed,
  recordObjectiveRequirementProgress
} from "./objectiveEvents";
import { completeObjective, findProgress } from "./objectives";

const OBJECTIVE_ONE = "objective:choose-first-route" as ObjectiveId;
const OBJECTIVE_TWO = "objective:build-first-schedule" as ObjectiveId;
const OBJECTIVE_THREE = "objective:run-first-operating-period" as ObjectiveId;
const OBJECTIVE_FOUR = "objective:review-first-report" as ObjectiveId;

const createSave = (): SaveGame =>
  createNewAirlineSave({
    userId: "user:objective-events-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: starterAirports[0]?.id,
    starterAircraftTypeId: aircraftTypes.find((aircraftType) => aircraftType.starterAircraft)?.id,
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: "2026-05-11T08:00:00.000Z",
    currentGameTime: "2026-05-11T08:00:00.000Z"
  });

const getProgress = (save: SaveGame, objectiveId: ObjectiveId): ObjectiveProgress => {
  const progress = findProgress(save, objectiveId);
  if (!progress) throw new Error(`Missing progress for ${objectiveId}`);
  return progress;
};

const withActiveObjective = (save: SaveGame, objectiveId: ObjectiveId): SaveGame => ({
  ...save,
  objectiveState: { ...save.objectiveState, activeObjectiveIds: [objectiveId] },
  objectiveProgress: save.objectiveProgress.map((progress) =>
    progress.objectiveId === objectiveId ? { ...progress, status: "active" } : progress
  )
});

const meetRequirements = (save: SaveGame, objectiveId: ObjectiveId): SaveGame => {
  const objective = save.objectives.find((item) => item.id === objectiveId);
  if (!objective) throw new Error(`Missing objective ${objectiveId}`);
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

describe("recordObjectiveRequirementProgress", () => {
  it("advances matching active requirements and caps at their targets", () => {
    const save = createSave();

    const first = recordObjectiveRequirementProgress(save, "choose-route");
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(getProgress(first.value, OBJECTIVE_ONE).requirementProgress).toEqual({
      "select-eligible-founder-route": 1
    });
    expect(getProgress(first.value, OBJECTIVE_ONE).status).toBe("active");

    const second = recordObjectiveRequirementProgress(first.value, "choose-route", 5);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    expect(getProgress(second.value, OBJECTIVE_ONE).requirementProgress).toEqual({
      "select-eligible-founder-route": 1
    });
    expect(save).not.toEqual(first.value);
  });

  it("leaves objectives without matching requirements unchanged", () => {
    const save = createSave();

    const result = recordObjectiveRequirementProgress(save, "review-report");

    expect(result).toEqual({ ok: true, value: save });
  });

  it("supports zero, default-target, and multi-amount progress updates", () => {
    const save = withActiveObjective(createSave(), OBJECTIVE_THREE);
    const zero = recordObjectiveRequirementProgress(save, "run-operating-period", 0);
    expect(zero).toEqual({ ok: true, value: save });

    const custom: SaveGame = {
      ...save,
      objectives: save.objectives.map((objective) =>
        objective.id === OBJECTIVE_THREE
          ? {
              ...objective,
              requirements: objective.requirements.map((requirement) => ({
                ...requirement,
                targetValue: undefined
              }))
            }
          : objective
      )
    };
    const first = recordObjectiveRequirementProgress(custom, "run-operating-period", 2);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(getProgress(first.value, OBJECTIVE_THREE).requirementProgress).toEqual({
      "complete-first-operating-period": 1
    });

    const multi: SaveGame = {
      ...save,
      objectives: save.objectives.map((objective) =>
        objective.id === OBJECTIVE_THREE
          ? {
              ...objective,
              requirements: objective.requirements.map((requirement) => ({
                ...requirement,
                targetValue: 5
              }))
            }
          : objective
      )
    };
    const two = recordObjectiveRequirementProgress(multi, "run-operating-period", 2);
    expect(two.ok).toBe(true);
    if (!two.ok) return;
    expect(
      getProgress(two.value, OBJECTIVE_THREE).requirementProgress[
        "complete-first-operating-period"
      ]
    ).toBe(2);
  });

  it("rejects negative or non-integer amounts", () => {
    const save = createSave();
    expect(recordObjectiveRequirementProgress(save, "choose-route", -1)).toEqual({
      ok: false,
      error: "invalid-progress-amount"
    });
    expect(recordObjectiveRequirementProgress(save, "choose-route", 1.5)).toEqual({
      ok: false,
      error: "invalid-progress-amount"
    });
  });

  it("fails on inconsistent active objective state without mutating the save", () => {
    const save = createSave();
    const snapshot = structuredClone(save);

    const missingObjective: SaveGame = { ...save, objectives: [] };
    expect(recordObjectiveRequirementProgress(missingObjective, "choose-route")).toEqual({
      ok: false,
      error: "objective-not-found"
    });

    const missingProgress: SaveGame = {
      ...save,
      objectiveProgress: save.objectiveProgress.filter(
        (progress) => progress.objectiveId !== OBJECTIVE_ONE
      )
    };
    expect(recordObjectiveRequirementProgress(missingProgress, "choose-route")).toEqual({
      ok: false,
      error: "objective-progress-missing"
    });

    const inactive: SaveGame = {
      ...save,
      objectiveProgress: save.objectiveProgress.map((progress) =>
        progress.objectiveId === OBJECTIVE_ONE ? { ...progress, status: "available" } : progress
      )
    };
    expect(recordObjectiveRequirementProgress(inactive, "choose-route")).toEqual({
      ok: false,
      error: "objective-not-active"
    });
    expect(save).toEqual(snapshot);
  });

  it("advances every matching requirement on active objectives once per objective", () => {
    const base = withActiveObjective(createSave(), OBJECTIVE_THREE);
    const objective = base.objectives.find((item) => item.id === OBJECTIVE_THREE);
    if (!objective) throw new Error("Missing objective fixture.");
    const duplicateRequirements = {
      ...objective,
      requirements: [
        { ...objective.requirements[0], id: "first" },
        { ...objective.requirements[0], id: "second" }
      ]
    };
    const save: SaveGame = {
      ...base,
      objectives: base.objectives.map((item) =>
        item.id === OBJECTIVE_THREE ? duplicateRequirements : item
      ),
      objectiveState: {
        ...base.objectiveState,
        activeObjectiveIds: [OBJECTIVE_THREE, OBJECTIVE_THREE]
      }
    };

    const result = recordObjectiveRequirementProgress(save, "run-operating-period");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(getProgress(result.value, OBJECTIVE_THREE).requirementProgress).toEqual({
      "complete-first-operating-period": 0,
      first: 1,
      second: 1
    });
  });
});

describe("claimObjectiveReward", () => {
  const completeObjectiveWithReward = (objectiveId: ObjectiveId): SaveGame => {
    const active = withActiveObjective(createSave(), objectiveId);
    const met = meetRequirements(active, objectiveId);
    const completed = completeObjective(met, objectiveId);
    if (!completed.ok) throw new Error(`Could not complete ${objectiveId}: ${completed.error}`);
    return completed.value;
  };

  it("activates and tracks the next objective, and records the claim flag", () => {
    const save = completeObjectiveWithReward(OBJECTIVE_ONE);
    expect(getProgress(save, OBJECTIVE_TWO).status).toBe("available");
    expect(save.objectiveState.trackedObjectiveId).toBeUndefined();

    const claimed = claimObjectiveReward(save, OBJECTIVE_ONE);

    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    expect(getProgress(claimed.value, OBJECTIVE_TWO).status).toBe("active");
    expect(claimed.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(claimed.value.objectiveState.activeObjectiveIds).toContain(OBJECTIVE_TWO);
    expect(claimed.value.airline.activeTrackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(claimed.value.trackedObjectiveId).toBe(OBJECTIVE_TWO);
    expect(isObjectiveRewardClaimed(claimed.value, OBJECTIVE_ONE)).toBe(true);
    expect(isObjectiveRewardClaimed(claimed.value, OBJECTIVE_TWO)).toBe(false);
  });

  it("applies declared feature unlock rewards and stamps unlock timestamps", () => {
    const save = completeObjectiveWithReward(OBJECTIVE_THREE);

    const claimed = claimObjectiveReward(save, OBJECTIVE_THREE);

    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    expect(claimed.value.airline.featureUnlocks).toContain("unlock:operations-report");
    expect(
      claimed.value.featureUnlocks.find((unlock) => unlock.id === "unlock:operations-report")
        ?.unlockedAt
    ).toBe(save.currentGameTime);
    expect(getProgress(claimed.value, OBJECTIVE_FOUR).status).toBe("active");
    expect(claimed.value.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_FOUR);
  });

  it("is idempotent after the reward has been claimed", () => {
    const save = completeObjectiveWithReward(OBJECTIVE_THREE);
    const claimed = claimObjectiveReward(save, OBJECTIVE_THREE);
    if (!claimed.ok) throw new Error("First claim failed.");

    const claimedAgain = claimObjectiveReward(claimed.value, OBJECTIVE_THREE);

    expect(claimedAgain).toEqual({ ok: true, value: claimed.value });
  });

  it("claims a completed objective with no available successor", () => {
    const save = completeObjectiveWithReward(OBJECTIVE_ONE);
    const withoutSuccessor: SaveGame = {
      ...save,
      objectiveProgress: save.objectiveProgress.map((progress) =>
        progress.objectiveId === OBJECTIVE_TWO
          ? { ...progress, status: "locked" }
          : progress
      )
    };

    const claimed = claimObjectiveReward(withoutSuccessor, OBJECTIVE_ONE);

    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    expect(claimed.value.objectiveState.trackedObjectiveId).toBeUndefined();
    expect(claimed.value.objectiveState.activeObjectiveIds).toEqual([]);
    expect(isObjectiveRewardClaimed(claimed.value, OBJECTIVE_ONE)).toBe(true);
  });

  it("skips successors that are not available and does not reactivate completed ones", () => {
    const save = completeObjectiveWithReward(OBJECTIVE_ONE);
    const withCompletedSecond: SaveGame = {
      ...save,
      objectiveProgress: save.objectiveProgress.map((progress) =>
        progress.objectiveId === OBJECTIVE_TWO
          ? { ...progress, status: "complete" }
          : progress
      )
    };

    const claimed = claimObjectiveReward(withCompletedSecond, OBJECTIVE_ONE);

    expect(claimed.ok).toBe(true);
    if (!claimed.ok) return;
    expect(claimed.value.objectiveState.activeObjectiveIds).toEqual([]);
  });

  it("fails for missing, incomplete, or unknown-unlock objectives", () => {
    const save = createSave();
    expect(claimObjectiveReward(save, "objective:missing" as ObjectiveId)).toEqual({
      ok: false,
      error: "objective-not-found"
    });

    const missingProgress: SaveGame = {
      ...save,
      objectiveProgress: save.objectiveProgress.filter(
        (progress) => progress.objectiveId !== OBJECTIVE_ONE
      )
    };
    expect(claimObjectiveReward(missingProgress, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-progress-missing"
    });

    expect(claimObjectiveReward(save, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-complete"
    });

    const completed = completeObjectiveWithReward(OBJECTIVE_THREE);
    const unknownUnlock: SaveGame = {
      ...completed,
      objectives: completed.objectives.map((objective) =>
        objective.id === OBJECTIVE_THREE
          ? {
              ...objective,
              rewards: {
                ...objective.rewards,
                unlockIds: ["unlock:missing" as FeatureUnlockId]
              }
            }
          : objective
      )
    };
    expect(claimObjectiveReward(unknownUnlock, OBJECTIVE_THREE)).toEqual({
      ok: false,
      error: "unknown-unlock"
    });
  });

  it("returns a failure when the available successor cannot be activated", () => {
    const save = completeObjectiveWithReward(OBJECTIVE_ONE);
    const wrongAct: SaveGame = {
      ...save,
      objectives: save.objectives.map((objective) =>
        objective.id === OBJECTIVE_TWO ? { ...objective, actId: "act2" } : objective
      )
    };

    expect(claimObjectiveReward(wrongAct, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-in-act-one"
    });
  });

  it("returns a failure when a successor is not trackable", () => {
    const save = completeObjectiveWithReward(OBJECTIVE_ONE);
    const untrackable: SaveGame = {
      ...save,
      objectives: save.objectives.map((objective) =>
        objective.id === OBJECTIVE_TWO ? { ...objective, trackable: false } : objective
      )
    };

    expect(claimObjectiveReward(untrackable, OBJECTIVE_ONE)).toEqual({
      ok: false,
      error: "objective-not-trackable"
    });
  });
});
