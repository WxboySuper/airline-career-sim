import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  actOneObjectives,
  actTwoFeatureUnlocks,
  actTwoObjectives,
  aircraftTypes,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import {
  careerObjectiveSchema,
  saveGameSchema,
  type CareerObjective,
  type FeatureUnlockId,
  type ObjectiveId,
  type SaveGame
} from "@airline-career-sim/shared";

import { createNewAirlineSave, validateSaveGameRelationships } from "../index.js";
import { activateObjective, makeObjectiveAvailable } from "./objectives.js";
import { applyObjectiveUnlocks, isContentVisible, isFeatureUnlocked } from "./unlocks.js";

const newSave = createNewAirlineSave({
  userId: "user:local-founder",
  airlineName: "Cedar Valley Air",
  airlineCode: "CVA",
  founderName: "Local Founder",
  starterAirportId: startingAirportChoices[0]?.id,
  starterAircraftTypeId: aircraftTypes.find((item) => item.starterAircraft)?.id,
  simulationPaceId: "standard",
  difficulty: "standard",
  createdAt: "2026-05-04T08:00:00.000-05:00",
  currentGameTime: "2026-05-04T08:00:00.000-05:00"
});

/**
 * A save written before the Act 2 stubs existed. It holds only the Act 1 catalog. Old saves must
 * keep parsing and keep honoring the Act 1 unlock rules.
 */
const legacySave: SaveGame = saveGameSchema.parse(
  JSON.parse(readFileSync(new URL("../fixtures/legacy-kalo-save.json", import.meta.url), "utf8"))
);

const ACT_TWO_ENTRY = "objective:operate-scheduled-routes" as ObjectiveId;
const ACT_ONE_OPERATING_PERIOD = "objective:run-first-operating-period" as ObjectiveId;
const OPERATIONS_REPORT = "unlock:operations-report" as FeatureUnlockId;
const SCHEDULED_ROUTE_AUTHORITY = "unlock:scheduled-route-authority" as FeatureUnlockId;

/**
 * Finds an objective definition in a save's catalog, failing the test when it is missing.
 *
 * @param save - Save whose catalog is searched.
 * @param objectiveId - Objective to find.
 * @returns The objective definition.
 */
const requireObjective = (save: SaveGame, objectiveId: ObjectiveId): CareerObjective => {
  const objective = save.objectives.find((item) => item.id === objectiveId);
  if (!objective) {
    throw new Error(`Missing objective in save catalog: ${objectiveId}`);
  }
  return objective;
};

describe("Act 2 stubs in a new save", () => {
  it("adds the Act 2 objectives as locked progress without starting them", () => {
    const act2Ids = actTwoObjectives.map((objective) => objective.id);
    const progressFor = (id: string) =>
      newSave.objectiveProgress.find((progress) => progress.objectiveId === id);

    for (const id of act2Ids) {
      expect(progressFor(id)?.status).toBe("locked");
    }
    expect(newSave.objectiveState.activeObjectiveIds).not.toContain(ACT_TWO_ENTRY);
    expect(newSave.trackedObjectiveId).not.toBe(ACT_TWO_ENTRY);
  });

  it("keeps Act 2 unlocks in the catalog but not in the airline's held unlocks", () => {
    for (const unlock of actTwoFeatureUnlocks) {
      expect(newSave.featureUnlocks.map((item) => item.id)).toContain(unlock.id);
      expect(isFeatureUnlocked(newSave, unlock.id as FeatureUnlockId)).toBe(false);
    }
    expect(validateSaveGameRelationships(newSave)).toEqual([]);
  });

  it("refuses to start an Act 2 objective through Act 1 transitions", () => {
    const entry = requireObjective(newSave, ACT_TWO_ENTRY);

    expect(entry.actId).toBe("act2");
    expect(makeObjectiveAvailable(newSave, ACT_TWO_ENTRY)).toEqual({
      ok: false,
      error: "objective-not-in-act-one"
    });
    expect(activateObjective(newSave, ACT_TWO_ENTRY)).toEqual({
      ok: false,
      error: "objective-not-in-act-one"
    });
  });

  it("grants a stub's unlock once, stamps it, and reports hidden content as visible after the grant", () => {
    const entry = requireObjective(newSave, ACT_TWO_ENTRY);
    expect(isContentVisible(newSave, [SCHEDULED_ROUTE_AUTHORITY])).toBe(false);

    const first = applyObjectiveUnlocks(newSave, entry);
    expect(first.ok).toBe(true);
    if (!first.ok) {
      throw new Error(first.error);
    }
    expect(isFeatureUnlocked(first.value, SCHEDULED_ROUTE_AUTHORITY)).toBe(true);
    expect(isContentVisible(first.value, [SCHEDULED_ROUTE_AUTHORITY])).toBe(true);
    const stamped = first.value.featureUnlocks.find(
      (unlock) => unlock.id === SCHEDULED_ROUTE_AUTHORITY
    );
    expect(stamped?.unlockedAt).toBe(newSave.currentGameTime);

    const second = applyObjectiveUnlocks(first.value, entry);
    expect(second).toEqual(first);
  });

  it("keeps an unlock's original stamp when a later objective names it again", () => {
    const entry = requireObjective(newSave, ACT_TWO_ENTRY);
    const consistentOperations = requireObjective(
      newSave,
      "objective:prove-consistent-operations" as ObjectiveId
    );
    const granted = applyObjectiveUnlocks(newSave, entry);
    if (!granted.ok) {
      throw new Error(granted.error);
    }
    const regranted = applyObjectiveUnlocks(
      { ...granted.value, currentGameTime: "2026-06-01T08:00:00.000-05:00" },
      {
        ...consistentOperations,
        rewards: { ...consistentOperations.rewards, unlockIds: [SCHEDULED_ROUTE_AUTHORITY] }
      }
    );

    expect(regranted.ok).toBe(true);
    if (!regranted.ok) {
      throw new Error(regranted.error);
    }
    const stamp = regranted.value.featureUnlocks.find(
      (unlock) => unlock.id === SCHEDULED_ROUTE_AUTHORITY
    )?.unlockedAt;
    expect(stamp).toBe(newSave.currentGameTime);
  });
});

describe("Act 2 stubs against an old save", () => {
  it("still parses and passes relationship checks without the Act 2 catalog", () => {
    expect(validateSaveGameRelationships(legacySave)).toEqual([]);
    expect(legacySave.objectives.map((objective) => objective.actId)).not.toContain("act2");
    expect(legacySave.featureUnlocks.map((unlock) => unlock.id)).not.toContain(
      SCHEDULED_ROUTE_AUTHORITY
    );
  });

  it("keeps granting Act 1 rewards exactly as before", () => {
    const operatingPeriod = requireObjective(legacySave, ACT_ONE_OPERATING_PERIOD);
    const result = applyObjectiveUnlocks(legacySave, operatingPeriod);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      throw new Error(result.error);
    }
    expect(isFeatureUnlocked(result.value, OPERATIONS_REPORT)).toBe(true);
    expect(result.value.airline.featureUnlocks).toContain(OPERATIONS_REPORT);
  });

  it("rejects an Act 2 reward with an explicit list of missing unlocks and leaves the save unchanged", () => {
    const entry = careerObjectiveSchema.parse(actTwoObjectives[0]);
    const result = applyObjectiveUnlocks(legacySave, entry);

    expect(result).toEqual({
      ok: false,
      error: "unknown-unlock",
      unknownUnlockIds: [SCHEDULED_ROUTE_AUTHORITY]
    });
    expect(legacySave.airline.featureUnlocks).not.toContain(SCHEDULED_ROUTE_AUTHORITY);
  });

  it("names every unknown Act 2 unlock in a multi-unlock reward", () => {
    const consistentOperations = careerObjectiveSchema.parse(actTwoObjectives[1]);
    const result = applyObjectiveUnlocks(legacySave, consistentOperations);

    expect(result).toEqual({
      ok: false,
      error: "unknown-unlock",
      unknownUnlockIds: ["unlock:multiple-scheduled-routes", "unlock:small-fleet-growth"]
    });
  });

  it("does not expose Act 1 objectives as Act 2 successors", () => {
    const act2Ids = new Set<string>(actTwoObjectives.map((objective) => objective.id));
    const successors = actOneObjectives.flatMap((objective) => [
      objective.nextObjectiveId,
      ...objective.rewards.nextObjectiveIds
    ]);

    expect(successors.some((id) => id !== undefined && act2Ids.has(id))).toBe(false);
  });
});
