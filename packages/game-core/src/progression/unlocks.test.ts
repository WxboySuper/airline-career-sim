import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";
import { aircraftTypes, startingAirportChoices } from "@airline-career-sim/game-data";
import { createNewAirlineSave } from "../index.js";
import { saveGameSchema, type FeatureUnlockId, type SaveGame } from "@airline-career-sim/shared";
import {
  applyObjectiveUnlocks,
  getMissingFeatureUnlocks,
  isContentVisible,
  isFeatureUnlocked
} from "./unlocks.js";

const save = createNewAirlineSave({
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
 * A save created before the reviewed airport data replaced the KALO and KMCW stubs. Old saves
 * must keep loading and keep honoring feature unlocks.
 */
const legacyKaloSave = saveGameSchema.parse(
  JSON.parse(readFileSync(new URL("../fixtures/legacy-kalo-save.json", import.meta.url), "utf8"))
);

const HELD_UNLOCK = "unlock:basic-dashboard" as FeatureUnlockId;
const OPERATIONS_REPORT = "unlock:operations-report" as FeatureUnlockId;
const MAINTENANCE_VIEW = "unlock:maintenance-view" as FeatureUnlockId;

/**
 * Finds the first objective whose rewards grant at least one feature unlock.
 *
 * @param source - Save whose objective catalog is searched.
 * @returns The rewarding objective, or undefined when the catalog has none.
 */
const findRewardingObjective = (source: SaveGame) =>
  source.objectives.find((item) => item.rewards.unlockIds.length > 0);

describe("objective unlocks", () => {
  it("applies declared rewards once and stamps catalog entries", () => {
    const objective = findRewardingObjective(save);
    expect(objective).toBeDefined();
    if (!objective) return;
    const result = applyObjectiveUnlocks(save, objective);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const updated = result.value;
    expect(updated.airline.featureUnlocks).toContain(objective.rewards.unlockIds[0]);
    expect(
      updated.featureUnlocks.find((item) => item.id === objective.rewards.unlockIds[0])?.unlockedAt
    ).toBe(save.currentGameTime);
    const twice = applyObjectiveUnlocks(
      { ...updated, currentGameTime: "2026-05-05T08:00:00.000-05:00" },
      objective
    );
    expect(twice.ok).toBe(true);
    if (!twice.ok) return;
    expect(twice.value.airline.featureUnlocks).toEqual(updated.airline.featureUnlocks);
    expect(twice.value.featureUnlocks).toEqual(updated.featureUnlocks);
    expect(save.airline.featureUnlocks).not.toContain(objective.rewards.unlockIds[0]);
    expect(
      save.featureUnlocks.find((item) => item.id === objective.rewards.unlockIds[0])?.unlockedAt
    ).toBeUndefined();
  });

  it("keeps a pre-existing unlock timestamp unchanged", () => {
    const objective = findRewardingObjective(save);
    expect(objective).toBeDefined();
    if (!objective) return;
    const id = objective.rewards.unlockIds[0];
    const stamped = {
      ...save,
      featureUnlocks: save.featureUnlocks.map((item) =>
        item.id === id ? { ...item, unlockedAt: "2026-01-01T00:00:00.000Z" } : item
      )
    };
    const result = applyObjectiveUnlocks(stamped, objective);
    expect(
      result.ok && result.value.featureUnlocks.find((item) => item.id === id)?.unlockedAt
    ).toBe("2026-01-01T00:00:00.000Z");
  });

  it("rejects unknown reward IDs without changing the save and names each unknown ID", () => {
    const source = save.objectives[0];
    expect(source).toBeDefined();
    if (!source) return;
    const missingA = "unlock:missing-a" as FeatureUnlockId;
    const missingB = "unlock:missing-b" as FeatureUnlockId;
    const objective = {
      ...source,
      rewards: {
        ...source.rewards,
        unlockIds: [HELD_UNLOCK, missingA, missingA, missingB]
      }
    };
    expect(applyObjectiveUnlocks(save, objective)).toEqual({
      ok: false,
      error: "unknown-unlock",
      unknownUnlockIds: [missingA, missingB]
    });
  });

  it("gates reward-locked content until the reward is applied", () => {
    const objective = {
      ...save.objectives[0],
      rewards: { unlockIds: [OPERATIONS_REPORT], nextObjectiveIds: [] }
    };
    expect(isContentVisible(save, [OPERATIONS_REPORT])).toBe(false);
    const granted = applyObjectiveUnlocks(save, objective);
    expect(granted.ok).toBe(true);
    if (!granted.ok) return;
    expect(isContentVisible(granted.value, [OPERATIONS_REPORT])).toBe(true);
    expect(isContentVisible(granted.value, [OPERATIONS_REPORT, MAINTENANCE_VIEW])).toBe(false);
  });

  it("applies rewards to an old save without disturbing the unlocks it already holds", () => {
    const objective = {
      ...legacyKaloSave.objectives[0],
      rewards: { unlockIds: [MAINTENANCE_VIEW], nextObjectiveIds: [] }
    };
    const heldBefore = legacyKaloSave.airline.featureUnlocks;
    expect(heldBefore).toContain(HELD_UNLOCK);
    expect(isFeatureUnlocked(legacyKaloSave, MAINTENANCE_VIEW)).toBe(false);

    const granted = applyObjectiveUnlocks(legacyKaloSave, objective);
    expect(granted.ok).toBe(true);
    if (!granted.ok) return;
    expect(granted.value.airline.featureUnlocks).toEqual([...heldBefore, MAINTENANCE_VIEW]);
    expect(isContentVisible(granted.value, [HELD_UNLOCK, MAINTENANCE_VIEW])).toBe(true);
  });
});

describe("feature unlock visibility", () => {
  it("shows content only when every required unlock is present", () => {
    const id = save.airline.featureUnlocks[0];
    expect(isFeatureUnlocked(save, id)).toBe(true);
    expect(isContentVisible(save, [id])).toBe(true);
    expect(isContentVisible(save, [])).toBe(true);
    const hidden = "unlock:maintenance-view" as FeatureUnlockId;
    const secondId = save.airline.featureUnlocks[1];
    expect(isContentVisible(save, [hidden])).toBe(false);
    expect(isContentVisible(save, [id, hidden])).toBe(false);
    expect(secondId).toBeDefined();
    if (secondId) expect(isContentVisible(save, [id, secondId])).toBe(true);
  });

  it("lists only the required unlocks the airline lacks, in requested order, once each", () => {
    const missingA = "unlock:missing-a" as FeatureUnlockId;
    const missingB = "unlock:missing-b" as FeatureUnlockId;
    expect(getMissingFeatureUnlocks(save, [missingB, HELD_UNLOCK, missingA, missingB])).toEqual([
      missingB,
      missingA
    ]);
    expect(getMissingFeatureUnlocks(save, [HELD_UNLOCK])).toEqual([]);
    expect(getMissingFeatureUnlocks(save, [])).toEqual([]);
  });

  it("keeps visibility and missing-unlock reports in agreement", () => {
    const requirements: FeatureUnlockId[][] = [
      [],
      [HELD_UNLOCK],
      [HELD_UNLOCK, MAINTENANCE_VIEW],
      [MAINTENANCE_VIEW]
    ];
    for (const required of requirements) {
      const visible = isContentVisible(save, required);
      expect(visible).toBe(getMissingFeatureUnlocks(save, required).length === 0);
    }
  });
});
