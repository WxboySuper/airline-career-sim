import { describe, expect, it } from "vitest";

import { aircraftTypes, startingAirportChoices } from "@airline-career-sim/game-data";
import {
  saveGameSchema,
  type ObjectiveId,
  type ObjectiveProgress,
  type SaveGame
} from "@airline-career-sim/shared";

import {
  COMMUTER_CERTIFICATION_APPLIED_FLAG,
  COMMUTER_CERTIFICATION_DECISION_ID,
  COMMUTER_CERTIFICATION_DECISION_OBJECTIVE_ID,
  COMMUTER_CERTIFICATION_PATH_UNLOCK_ID,
  COMMUTER_CERTIFICATION_RELIABILITY_OBJECTIVE_ID,
  COMMUTER_CERTIFICATION_RELIABILITY_TARGET,
  COMMUTER_CERTIFICATION_WAITING_FLAG,
  applyObjectiveUnlocks,
  completeObjective,
  createNewAirlineSave,
  evaluateCommuterCertificationReadiness,
  recordCommuterCertificationDecision
} from "../index";

const baseOptions = {
  userId: "user:commuter-certification-test" as const,
  airlineName: "Cedar Valley Air",
  airlineCode: "CVA",
  founderName: "Certification Tester",
  starterAirportId: startingAirportChoices[0]?.id,
  starterAircraftTypeId: aircraftTypes.find((aircraftType) => aircraftType.starterAircraft)?.id,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const,
  createdAt: "2026-05-04T08:00:00.000-05:00",
  currentGameTime: "2026-05-04T08:00:00.000-05:00"
};

const RELIABILITY_OBJECTIVE_ID: ObjectiveId = COMMUTER_CERTIFICATION_RELIABILITY_OBJECTIVE_ID;
const DECISION_OBJECTIVE_ID: ObjectiveId = COMMUTER_CERTIFICATION_DECISION_OBJECTIVE_ID;
const RELIABLE_DAYS_REQUIREMENT_ID = "operate-reliable-scheduled-service";
const CASH_RESERVE_REQUIREMENT_ID = "retain-positive-cash";

/**
 * Creates a fresh Act 1 save for certification readiness tests.
 *
 * @returns Validated bootstrap save.
 */
const createSave = (): SaveGame => createNewAirlineSave(baseOptions);

/**
 * Finds one objective's progress record.
 *
 * @param save - Save state to inspect.
 * @param objectiveId - Objective ID to look up.
 * @returns Matching progress record.
 */
const getProgress = (save: SaveGame, objectiveId: ObjectiveId): ObjectiveProgress => {
  const progress = save.objectiveProgress.find((item) => item.objectiveId === objectiveId);
  if (!progress) {
    throw new Error(`Missing progress fixture for ${objectiveId}`);
  }
  return progress;
};

/**
 * Fills every requirement on an objective to its target and marks the objective active.
 *
 * @param save - Save state to update.
 * @param objectiveId - Objective whose requirements are satisfied.
 * @returns A new save with the objective's requirements met.
 */
const withMetRequirements = (save: SaveGame, objectiveId: ObjectiveId): SaveGame => {
  const objective = save.objectives.find((item) => item.id === objectiveId);
  if (!objective) {
    throw new Error(`Missing objective fixture for ${objectiveId}`);
  }
  const requirementProgress = Object.fromEntries(
    objective.requirements.map((requirement) => [requirement.id, requirement.targetValue ?? 1])
  );
  return {
    ...save,
    objectiveProgress: save.objectiveProgress.map((progress) =>
      progress.objectiveId === objectiveId
        ? { ...progress, status: "active", requirementProgress }
        : progress
    )
  };
};

/**
 * Creates a save where Prove Scheduled Reliability is complete and its certification path is open.
 *
 * @returns Save fixture ready to apply for Scheduled Commuter status.
 */
const createReadySave = (): SaveGame => {
  const prepared = withMetRequirements(createSave(), RELIABILITY_OBJECTIVE_ID);
  const completed = completeObjective(
    prepared,
    RELIABILITY_OBJECTIVE_ID,
    "2026-05-10T08:00:00.000-05:00"
  );
  if (!completed.ok) {
    throw new Error(`Objective completion fixture failed: ${completed.error}`);
  }
  const objective = completed.value.objectives.find((item) => item.id === RELIABILITY_OBJECTIVE_ID);
  if (!objective) {
    throw new Error("Missing reliability objective fixture.");
  }
  const unlocked = applyObjectiveUnlocks(completed.value, objective);
  if (!unlocked.ok) {
    throw new Error(`Unlock fixture failed: ${unlocked.error}`);
  }
  return unlocked.value;
};

/**
 * Replaces requirement progress values for one objective in a test fixture.
 *
 * @param save - Save state to update.
 * @param objectiveId - Objective whose progress changes.
 * @param update - Requirement progress entries to merge.
 * @returns A new save with the merged requirement progress.
 */
const withRequirementProgress = (
  save: SaveGame,
  objectiveId: ObjectiveId,
  update: Readonly<Record<string, number>>
): SaveGame => ({
  ...save,
  objectiveProgress: save.objectiveProgress.map((progress) =>
    progress.objectiveId === objectiveId
      ? { ...progress, requirementProgress: { ...progress.requirementProgress, ...update } }
      : progress
  )
});

/**
 * Sets the save's finance cash balance.
 *
 * @param save - Save state to update.
 * @param currentCash - Cash balance to store.
 * @returns A new save with the cash balance updated.
 */
const withCash = (save: SaveGame, currentCash: number): SaveGame => ({
  ...save,
  financeState: { ...save.financeState, currentCash }
});

/**
 * Sets the airline's reliability score.
 *
 * @param save - Save state to update.
 * @param reliability - Reliability score to store.
 * @returns A new save with the reliability score updated.
 */
const withReliability = (save: SaveGame, reliability: number): SaveGame => ({
  ...save,
  airline: { ...save.airline, reliability }
});

describe("commuter certification readiness", () => {
  it("is ready only when every requirement passes and never mutates the save", () => {
    const freshSave = createSave();
    const freshSnapshot = structuredClone(freshSave);
    const freshReadiness = evaluateCommuterCertificationReadiness(freshSave);

    expect(freshReadiness.ready).toBe(false);
    expect(freshReadiness.checks).toHaveLength(4);
    expect(freshReadiness.unmetChecks.map((check) => check.id)).toEqual([
      "certification-path-unlocked",
      "reliable-scheduled-days",
      "cash-reserve"
    ]);
    expect(freshReadiness.unmetChecks.every((check) => check.reason.length > 0)).toBe(true);
    expect(freshReadiness.checks.find((check) => check.id === "reliability-target")).toEqual({
      id: "reliability-target",
      met: true,
      requirement: `Maintain airline reliability at or above ${COMMUTER_CERTIFICATION_RELIABILITY_TARGET}.`,
      currentValue: 100,
      targetValue: COMMUTER_CERTIFICATION_RELIABILITY_TARGET
    });
    expect(freshSave).toEqual(freshSnapshot);

    const readySave = createReadySave();
    const readySnapshot = structuredClone(readySave);
    const readyReadiness = evaluateCommuterCertificationReadiness(readySave);

    expect(readyReadiness.ready).toBe(true);
    expect(readyReadiness.unmetChecks).toEqual([]);
    expect(readyReadiness.checks).toHaveLength(4);
    expect(readyReadiness.checks.every((check) => check.met)).toBe(true);
    expect(readyReadiness.checks.every((check) => check.reason === undefined)).toBe(true);
    expect(readySave).toEqual(readySnapshot);
    expect(readySave.storyState.majorDecisions).toEqual([]);
    expect(readySave.storyState.flags).not.toContain(COMMUTER_CERTIFICATION_APPLIED_FLAG);
  });

  it("blocks readiness with a specific actionable reason for a locked certification path", () => {
    const readySave = createReadySave();
    const lockedSave: SaveGame = {
      ...readySave,
      airline: {
        ...readySave.airline,
        featureUnlocks: readySave.airline.featureUnlocks.filter(
          (id) => id !== COMMUTER_CERTIFICATION_PATH_UNLOCK_ID
        )
      }
    };

    const readiness = evaluateCommuterCertificationReadiness(lockedSave);

    expect(readiness.ready).toBe(false);
    expect(readiness.unmetChecks).toHaveLength(1);
    expect(readiness.unmetChecks[0]).toMatchObject({
      id: "certification-path-unlocked",
      requirement: "Open the Scheduled Commuter certification path.",
      reason: expect.stringContaining("Prove Scheduled Reliability")
    });
  });

  it("blocks readiness with progress details until reliable scheduled days are complete", () => {
    const readySave = createReadySave();
    const partialSave = withRequirementProgress(readySave, RELIABILITY_OBJECTIVE_ID, {
      [RELIABLE_DAYS_REQUIREMENT_ID]: 2
    });

    const readiness = evaluateCommuterCertificationReadiness(partialSave);

    expect(readiness.ready).toBe(false);
    expect(readiness.unmetChecks).toEqual([
      {
        id: "reliable-scheduled-days",
        requirement: "Operate five scheduled days at or above the reliability target.",
        reason: "Operate 5 reliable scheduled days before applying (current: 2 of 5).",
        currentValue: 2,
        targetValue: 5
      }
    ]);
  });

  it("blocks readiness when airline reliability falls below the target", () => {
    const readySave = createReadySave();
    const unreliableSave = withReliability(readySave, 72);

    const readiness = evaluateCommuterCertificationReadiness(unreliableSave);

    expect(readiness.ready).toBe(false);
    expect(readiness.unmetChecks).toEqual([
      {
        id: "reliability-target",
        requirement: "Maintain airline reliability at or above 85.",
        reason: "Raise airline reliability to at least 85 before applying (current: 72).",
        currentValue: 72,
        targetValue: 85
      }
    ]);
  });

  it("reads the reliability target threshold from the objective requirement when present", () => {
    const readySave = createReadySave();
    const raisedThreshold: SaveGame = {
      ...readySave,
      objectives: readySave.objectives.map((objective) =>
        objective.id === RELIABILITY_OBJECTIVE_ID
          ? {
              ...objective,
              requirements: objective.requirements.map((requirement) =>
                requirement.type === "maintain-reliability"
                  ? { ...requirement, thresholdPercent: 90 }
                  : requirement
              )
            }
          : objective
      )
    };

    const readiness = evaluateCommuterCertificationReadiness(withReliability(raisedThreshold, 89));

    expect(readiness.ready).toBe(false);
    expect(readiness.unmetChecks).toContainEqual({
      id: "reliability-target",
      requirement: "Maintain airline reliability at or above 90.",
      reason: "Raise airline reliability to at least 90 before applying (current: 89).",
      currentValue: 89,
      targetValue: 90
    });
  });

  it("blocks readiness when cash or recorded cash reserve progress is insufficient", () => {
    const readySave = createReadySave();
    const noCashReadiness = evaluateCommuterCertificationReadiness(withCash(readySave, 0));
    const unrecordedCashReadiness = evaluateCommuterCertificationReadiness(
      withRequirementProgress(readySave, RELIABILITY_OBJECTIVE_ID, {
        [CASH_RESERVE_REQUIREMENT_ID]: 0
      })
    );

    expect(noCashReadiness.ready).toBe(false);
    expect(noCashReadiness.unmetChecks).toEqual([
      {
        id: "cash-reserve",
        requirement: "Keep enough cash on hand to qualify for commuter review.",
        reason: "Keep at least 1 in cash to qualify for commuter review (current cash: 0).",
        currentValue: 0,
        targetValue: 1
      }
    ]);
    expect(unrecordedCashReadiness.ready).toBe(false);
    expect(unrecordedCashReadiness.unmetChecks).toEqual([
      {
        id: "cash-reserve",
        requirement: "Keep enough cash on hand to qualify for commuter review.",
        reason:
          "Record the cash reserve requirement on Prove Scheduled Reliability before applying (recorded: 0 of 1).",
        currentValue: 125000,
        targetValue: 1
      }
    ]);
  });

  it("accepts exact threshold values for reliability, cash, and reliable days", () => {
    const readySave = createReadySave();
    const thresholdSave = withCash(
      withReliability(readySave, COMMUTER_CERTIFICATION_RELIABILITY_TARGET),
      1
    );

    const readiness = evaluateCommuterCertificationReadiness(thresholdSave);

    expect(readiness.ready).toBe(true);
    expect(readiness.unmetChecks).toEqual([]);
  });

  it("reports missing objective, progress, or requirement data as actionable unmet checks", () => {
    const readySave = createReadySave();
    const missingObjectiveSave: SaveGame = {
      ...readySave,
      objectives: readySave.objectives.filter(
        (objective) => objective.id !== RELIABILITY_OBJECTIVE_ID
      ),
      objectiveProgress: readySave.objectiveProgress.filter(
        (progress) => progress.objectiveId !== RELIABILITY_OBJECTIVE_ID
      )
    };
    const missingObjective = evaluateCommuterCertificationReadiness(missingObjectiveSave);

    expect(missingObjective.ready).toBe(false);
    expect(missingObjective.unmetChecks.map((check) => check.id)).toEqual([
      "reliable-scheduled-days",
      "cash-reserve"
    ]);
    expect(missingObjective.unmetChecks.every((check) => check.reason.includes("missing"))).toBe(
      true
    );

    const missingProgressSave: SaveGame = {
      ...readySave,
      objectiveProgress: readySave.objectiveProgress.filter(
        (progress) => progress.objectiveId !== RELIABILITY_OBJECTIVE_ID
      )
    };
    const missingProgress = evaluateCommuterCertificationReadiness(missingProgressSave);

    expect(missingProgress.ready).toBe(false);
    expect(missingProgress.unmetChecks.map((check) => check.id)).toEqual([
      "reliable-scheduled-days",
      "cash-reserve"
    ]);
    expect(missingProgress.unmetChecks.map((check) => check.currentValue)).toEqual([0, 125000]);
  });

  it("defaults missing requirement targets to one day and one cash unit", () => {
    const readySave = createReadySave();
    const withoutTargets: SaveGame = {
      ...readySave,
      objectives: readySave.objectives.map((objective) =>
        objective.id === RELIABILITY_OBJECTIVE_ID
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
    const ready = evaluateCommuterCertificationReadiness(withoutTargets);
    const blocked = evaluateCommuterCertificationReadiness(
      withRequirementProgress(withoutTargets, RELIABILITY_OBJECTIVE_ID, {
        [RELIABLE_DAYS_REQUIREMENT_ID]: 0
      })
    );

    expect(ready.ready).toBe(true);
    expect(blocked.ready).toBe(false);
    expect(blocked.unmetChecks).toMatchObject([
      {
        id: "reliable-scheduled-days",
        reason: "Operate 1 reliable scheduled days before applying (current: 0 of 1).",
        currentValue: 0,
        targetValue: 1
      }
    ]);
  });
});

describe("scheduled commuter certification decision", () => {
  it("does not fire or record anything until the player makes an explicit decision", () => {
    const readySave = createReadySave();
    const readiness = evaluateCommuterCertificationReadiness(readySave);

    expect(readiness.ready).toBe(true);
    expect(readySave.storyState.majorDecisions).toEqual([]);
    expect(readySave.storyState.flags).not.toContain(COMMUTER_CERTIFICATION_APPLIED_FLAG);
    expect(readySave.storyState.flags).not.toContain(COMMUTER_CERTIFICATION_WAITING_FLAG);
    expect(getProgress(readySave, DECISION_OBJECTIVE_ID).status).toBe("available");
    expect(readySave.objectiveState.completedObjectiveIds).not.toContain(DECISION_OBJECTIVE_ID);
    expect(readySave.storyState.currentAct).toBe("act1");
  });

  it("rejects applying before requirements are met and leaves the save unchanged", () => {
    const freshSave = createSave();
    const snapshot = structuredClone(freshSave);

    const result = recordCommuterCertificationDecision(freshSave, "apply");

    expect(result.ok).toBe(false);
    if (result.ok) {
      return;
    }
    expect(result.error).toBe("certification-requirements-unmet");
    expect(result.readiness.ready).toBe(false);
    expect(result.readiness.unmetChecks.length).toBeGreaterThan(0);
    expect(freshSave).toEqual(snapshot);
  });

  it("allows the player to choose to wait when not ready without advancing anything", () => {
    const freshSave = createSave();
    const snapshot = structuredClone(freshSave);
    const decidedAt = "2026-05-06T09:30:00.000-05:00";

    const result = recordCommuterCertificationDecision(freshSave, "wait", decidedAt);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.decision).toBe("wait");
    expect(result.value.decidedAt).toBe(decidedAt);
    expect(result.value.readiness.ready).toBe(false);
    expect(freshSave).toEqual(snapshot);

    const updated = result.value.save;
    expect(updated.storyState.flags).toContain(COMMUTER_CERTIFICATION_WAITING_FLAG);
    expect(updated.storyState.flags).not.toContain(COMMUTER_CERTIFICATION_APPLIED_FLAG);
    expect(updated.storyState.majorDecisions).toEqual([
      {
        id: COMMUTER_CERTIFICATION_DECISION_ID,
        label: "Scheduled Commuter certification application",
        decidedAt,
        notes: "Player chose to wait and continue operating as a founder service."
      }
    ]);
    expect(updated.storyState.currentAct).toBe("act1");
    expect(updated.storyState.currentChapter).toBe("founder-operator");
    expect(getProgress(updated, DECISION_OBJECTIVE_ID).status).toBe("locked");
    expect(updated.objectiveState.completedObjectiveIds).toEqual(
      freshSave.objectiveState.completedObjectiveIds
    );
    expect(updated.airline.featureUnlocks).toEqual(freshSave.airline.featureUnlocks);
    expect(() => saveGameSchema.parse(updated)).not.toThrow();
  });

  it("records an apply decision only when ready and never completes the decision objective", () => {
    const readySave = createReadySave();
    const snapshot = structuredClone(readySave);

    const result = recordCommuterCertificationDecision(readySave, "apply");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.decision).toBe("apply");
    expect(result.value.decidedAt).toBe(readySave.currentGameTime);
    expect(result.value.readiness.ready).toBe(true);
    expect(readySave).toEqual(snapshot);

    const updated = result.value.save;
    expect(updated.storyState.flags).toContain(COMMUTER_CERTIFICATION_APPLIED_FLAG);
    expect(updated.storyState.flags).not.toContain(COMMUTER_CERTIFICATION_WAITING_FLAG);
    expect(updated.storyState.majorDecisions).toEqual([
      {
        id: COMMUTER_CERTIFICATION_DECISION_ID,
        label: "Scheduled Commuter certification application",
        decidedAt: readySave.currentGameTime,
        notes: "Player chose to apply for Scheduled Commuter certification."
      }
    ]);
    expect(updated.storyState.currentAct).toBe("act1");
    expect(updated.storyState.currentChapter).toBe("founder-operator");
    expect(getProgress(updated, DECISION_OBJECTIVE_ID)).toEqual(
      getProgress(readySave, DECISION_OBJECTIVE_ID)
    );
    expect(getProgress(updated, DECISION_OBJECTIVE_ID).status).toBe("available");
    expect(updated.objectiveState.completedObjectiveIds).toEqual(
      readySave.objectiveState.completedObjectiveIds
    );
    expect(updated.airline.featureUnlocks).toEqual(readySave.airline.featureUnlocks);
    expect(() => saveGameSchema.parse(updated)).not.toThrow();
  });

  it("lets a waiting player apply later and replaces the waiting record", () => {
    const readySave = createReadySave();
    const waited = recordCommuterCertificationDecision(
      readySave,
      "wait",
      "2026-05-10T09:00:00.000-05:00"
    );
    if (!waited.ok) {
      throw new Error(waited.error);
    }

    const applied = recordCommuterCertificationDecision(
      waited.value.save,
      "apply",
      "2026-05-11T09:00:00.000-05:00"
    );

    expect(applied.ok).toBe(true);
    if (!applied.ok) {
      return;
    }
    const updated = applied.value.save;
    expect(updated.storyState.flags).toContain(COMMUTER_CERTIFICATION_APPLIED_FLAG);
    expect(updated.storyState.flags).not.toContain(COMMUTER_CERTIFICATION_WAITING_FLAG);
    expect(updated.storyState.majorDecisions).toHaveLength(1);
    expect(updated.storyState.majorDecisions[0]).toMatchObject({
      id: COMMUTER_CERTIFICATION_DECISION_ID,
      decidedAt: "2026-05-11T09:00:00.000-05:00",
      notes: "Player chose to apply for Scheduled Commuter certification."
    });
  });

  it("rejects further apply or wait choices once an application is recorded", () => {
    const readySave = createReadySave();
    const applied = recordCommuterCertificationDecision(readySave, "apply");
    if (!applied.ok) {
      throw new Error(applied.error);
    }
    const appliedSnapshot = structuredClone(applied.value.save);

    const secondApply = recordCommuterCertificationDecision(applied.value.save, "apply");
    const laterWait = recordCommuterCertificationDecision(applied.value.save, "wait");

    expect(secondApply.ok).toBe(false);
    if (!secondApply.ok) {
      expect(secondApply.error).toBe("certification-already-applied");
      expect(secondApply.readiness.ready).toBe(true);
    }
    expect(laterWait.ok).toBe(false);
    if (!laterWait.ok) {
      expect(laterWait.error).toBe("certification-already-applied");
    }
    expect(applied.value.save).toEqual(appliedSnapshot);
  });

  it("keeps unrelated existing story decisions and flags intact", () => {
    const readySave = createReadySave();
    const priorDecision = {
      id: "decision:existing-choice",
      label: "Existing decision",
      decidedAt: "2026-05-05T08:00:00.000-05:00",
      notes: "Recorded before certification."
    };
    const saveWithHistory: SaveGame = {
      ...readySave,
      storyState: {
        ...readySave.storyState,
        flags: [...readySave.storyState.flags, "existing-flag"],
        majorDecisions: [priorDecision]
      }
    };

    const result = recordCommuterCertificationDecision(saveWithHistory, "wait");

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.save.storyState.flags).toContain("existing-flag");
    expect(result.value.save.storyState.majorDecisions).toEqual([
      priorDecision,
      expect.objectContaining({ id: COMMUTER_CERTIFICATION_DECISION_ID })
    ]);
  });
});
