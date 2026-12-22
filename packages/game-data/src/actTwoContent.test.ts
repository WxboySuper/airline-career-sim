import { describe, expect, it } from "vitest";

import { careerObjectiveSchema, featureUnlockSchema } from "@airline-career-sim/shared";

import {
  ACT_ONE_ID,
  actOneFeatureUnlocks,
  actOneMetadata,
  actOneObjectives
} from "./actOneContent";
import {
  ACT_TWO_ENTRY_OBJECTIVE_ID,
  ACT_TWO_ID,
  actTwoFeatureUnlocks,
  actTwoObjectives
} from "./actTwoContent";

const unique = (ids: readonly string[]) => new Set(ids).size === ids.length;

describe("Act 2 objective and unlock stubs", () => {
  it("validates every stub against the shared career schemas", () => {
    for (const unlock of actTwoFeatureUnlocks) {
      expect(() => featureUnlockSchema.parse(unlock)).not.toThrow();
    }
    for (const objective of actTwoObjectives) {
      expect(() => careerObjectiveSchema.parse(objective)).not.toThrow();
    }
  });

  it("keeps Act 2 IDs unique and ordered, starting at the entry objective", () => {
    const objectiveIds = actTwoObjectives.map((objective) => objective.id);
    const unlockIds = actTwoFeatureUnlocks.map((unlock) => unlock.id);

    expect(unique(objectiveIds)).toBe(true);
    expect(unique(unlockIds)).toBe(true);
    expect(actTwoObjectives.map((objective) => objective.order)).toEqual([1, 2, 3]);
    expect(objectiveIds[0]).toBe(ACT_TWO_ENTRY_OBJECTIVE_ID);
  });

  it("only links objectives and rewards inside the Act 2 catalog", () => {
    const objectiveIds = new Set(actTwoObjectives.map((objective) => objective.id));
    const unlockIds = new Set(actTwoFeatureUnlocks.map((unlock) => unlock.id));

    for (const objective of actTwoObjectives) {
      expect(objective.actId).toBe(ACT_TWO_ID);
      if (objective.nextObjectiveId) {
        expect(objectiveIds.has(objective.nextObjectiveId)).toBe(true);
      }
      for (const nextId of objective.rewards.nextObjectiveIds) {
        expect(objectiveIds.has(nextId)).toBe(true);
      }
      for (const unlockId of objective.rewards.unlockIds) {
        expect(unlockIds.has(unlockId)).toBe(true);
      }
    }
  });

  it("credits every Act 2 unlock to the objective whose reward grants it", () => {
    for (const unlock of actTwoFeatureUnlocks) {
      const source = actTwoObjectives.find((objective) => objective.id === unlock.sourceObjectiveId);

      expect(source?.rewards.unlockIds).toContain(unlock.id);
    }
  });

  it("keeps Act 2 hidden until its objectives are wired into the story", () => {
    for (const objective of actTwoObjectives) {
      expect(objective.visible).toBe(false);
    }
  });

  it("keeps Act 1 content unchanged so Act 2 cannot be reached from Act 1 yet", () => {
    const act2ObjectiveIds = new Set<string>(actTwoObjectives.map((objective) => objective.id));
    const act2UnlockIds = new Set<string>(actTwoFeatureUnlocks.map((unlock) => unlock.id));

    for (const objective of actOneObjectives) {
      expect(objective.actId).toBe(ACT_ONE_ID);
      const successorIds = [objective.nextObjectiveId, ...objective.rewards.nextObjectiveIds];
      expect(
        successorIds.some((id) => id !== undefined && act2ObjectiveIds.has(id))
      ).toBe(false);
      expect(objective.rewards.unlockIds.some((id) => act2UnlockIds.has(id))).toBe(false);
    }
    expect(actOneMetadata.startingFeatureUnlockIds.some((id) => act2UnlockIds.has(id))).toBe(
      false
    );
    expect(actOneFeatureUnlocks.every((unlock) => unlock.actId === ACT_ONE_ID)).toBe(true);
  });

  it("does not collide with Act 1 objective or unlock IDs", () => {
    const actOneIds = new Set<string>([
      ...actOneObjectives.map((objective) => objective.id),
      ...actOneFeatureUnlocks.map((unlock) => unlock.id)
    ]);
    const actTwoIds = [
      ...actTwoObjectives.map((objective) => objective.id),
      ...actTwoFeatureUnlocks.map((unlock) => unlock.id)
    ];

    expect(actTwoIds.some((id) => actOneIds.has(id))).toBe(false);
  });
});
