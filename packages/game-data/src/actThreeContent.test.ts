import { describe, expect, it } from "vitest";

import { careerObjectiveSchema } from "@airline-career-sim/shared";

import { actOneObjectives } from "./actOneContent";
import { actTwoObjectives } from "./actTwoContent";
import {
  ACT_THREE_ID,
  ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID,
  actThreeObjectives
} from "./actThreeContent";

const trigger = actThreeObjectives.find(
  (objective) => objective.id === ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID
);

describe("Act 3 partner trigger objective stub", () => {
  it("contains exactly one trigger objective that validates against the career schema", () => {
    expect(actThreeObjectives.map((objective) => objective.id)).toEqual([
      ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID
    ]);
    expect(() => careerObjectiveSchema.parse(trigger)).not.toThrow();
  });

  it("is an Act 3 regional-partner objective that stays hidden until the offer flow ships", () => {
    expect(trigger?.actId).toBe(ACT_THREE_ID);
    expect(trigger?.phase).toBe("regional-partner");
    expect(trigger?.visible).toBe(false);
  });

  it("grants no unlocks and leads to no successor, so reward claims cannot start it", () => {
    expect(trigger?.rewards.unlockIds).toEqual([]);
    expect(trigger?.rewards.nextObjectiveIds).toEqual([]);
    expect(trigger?.nextObjectiveId).toBeUndefined();
  });

  it("is not listed as a successor by any Act 1 or Act 2 objective", () => {
    const successors = [...actOneObjectives, ...actTwoObjectives].flatMap((objective) => [
      objective.nextObjectiveId,
      ...objective.rewards.nextObjectiveIds
    ]);

    expect(successors).not.toContain(ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID);
  });

  it("uses an objective ID that does not collide with Act 1 or Act 2 IDs", () => {
    const earlierIds = [...actOneObjectives, ...actTwoObjectives].map((objective) => objective.id);

    expect(earlierIds).not.toContain(ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID);
  });
});
