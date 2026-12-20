import { describe, expect, it } from "vitest";
import { aircraftTypes, starterAirports } from "@airline-career-sim/game-data";
import { createNewAirlineSave } from "../index.js";
import { applyObjectiveUnlocks, isContentVisible, isFeatureUnlocked } from "./unlocks.js";

const save = createNewAirlineSave({
  userId: "user:local-founder", airlineName: "Cedar Valley Air", airlineCode: "CVA", founderName: "Local Founder",
  starterAirportId: starterAirports[0]?.id, starterAircraftTypeId: aircraftTypes.find((item) => item.starterAircraft)?.id,
  simulationPaceId: "standard", difficulty: "standard", createdAt: "2026-05-04T08:00:00.000-05:00",
  currentGameTime: "2026-05-04T08:00:00.000-05:00"
});

describe("objective unlocks", () => {
  it("applies declared rewards once and stamps catalog entries", () => {
    const objective = save.objectives.find((item) => item.rewards.unlockIds.length > 0);
    expect(objective).toBeDefined();
    if (!objective) return;
    const updated = applyObjectiveUnlocks(save, objective);
    expect(updated.airline.featureUnlocks).toContain(objective.rewards.unlockIds[0]);
    expect(updated.featureUnlocks.find((item) => item.id === objective.rewards.unlockIds[0])?.unlockedAt).toBe(save.currentGameTime);
    const twice = applyObjectiveUnlocks({ ...updated, currentGameTime: "2026-05-05T08:00:00.000-05:00" }, objective);
    expect(twice.airline.featureUnlocks).toEqual(updated.airline.featureUnlocks);
    expect(twice.featureUnlocks).toEqual(updated.featureUnlocks);
  });

  it("shows content only when every required unlock is present", () => {
    const id = save.airline.featureUnlocks[0];
    expect(isFeatureUnlocked(save, id)).toBe(true);
    expect(isContentVisible(save, [id])).toBe(true);
    expect(isContentVisible(save, [])).toBe(true);
    expect(isContentVisible(save, ["unlock:maintenance-view"])).toBe(false);
  });
});
