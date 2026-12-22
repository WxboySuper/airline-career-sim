import { describe, expect, it } from "vitest";
import { aircraftTypes, startingAirportChoices } from "@airline-career-sim/game-data";
import { createNewAirlineSave } from "../index.js";
import type { FeatureUnlockId } from "@airline-career-sim/shared";
import { applyObjectiveUnlocks, isContentVisible, isFeatureUnlocked } from "./unlocks.js";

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

describe("objective unlocks", () => {
  it("applies declared rewards once and stamps catalog entries", () => {
    const objective = save.objectives.find((item) => item.rewards.unlockIds.length > 0);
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
    const objective = save.objectives.find((item) => item.rewards.unlockIds.length > 0);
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

  it("rejects unknown reward IDs without changing the save", () => {
    const source = save.objectives[0];
    expect(source).toBeDefined();
    if (!source) return;
    const objective = {
      ...source,
      rewards: { ...source.rewards, unlockIds: ["unlock:missing" as FeatureUnlockId] }
    };
    expect(applyObjectiveUnlocks(save, objective)).toEqual({ ok: false, error: "unknown-unlock" });
  });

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
});
