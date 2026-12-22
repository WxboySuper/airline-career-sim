import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID,
  ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID,
  startingAirportChoices,
  aircraftTypes
} from "@airline-career-sim/game-data";
import {
  saveGameSchema,
  type ObjectiveId,
  type ObjectiveProgress,
  type SaveGame
} from "@airline-career-sim/shared";

import { createNewAirlineSave, validateSaveGameRelationships } from "../index.js";
import { claimObjectiveReward } from "./objectiveEvents";
import { updateObjectiveProgressFromManualOperations } from "./objectiveProgress";
import { applyObjectiveUnlocks, isFeatureUnlocked } from "./unlocks";
import {
  evaluateRegionalPartnerReadiness,
  makeRegionalPartnerTriggerAvailable,
  REGIONAL_PARTNER_RELIABILITY_TARGET,
  REGIONAL_PARTNER_RECURRING_CONTRACTS_UNLOCK_ID,
  type RegionalPartnerReadinessCheckId
} from "./regionalPartnerTrigger";

const TRIGGER = ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID as ObjectiveId;
const ATTENTION = ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID as ObjectiveId;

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

/** A save written before the Act 2 and Act 3 catalogs existed. */
const legacySave: SaveGame = saveGameSchema.parse(
  JSON.parse(readFileSync(new URL("../fixtures/legacy-kalo-save.json", import.meta.url), "utf8"))
);

/**
 * Replaces the progress record for one objective in a save.
 *
 * @param save - Save to update.
 * @param objectiveId - Objective whose progress changes.
 * @param patch - Fields to merge into the progress record.
 * @returns A new save with the patched progress record.
 */
const patchProgress = (
  save: SaveGame,
  objectiveId: ObjectiveId,
  patch: Partial<ObjectiveProgress>
): SaveGame => ({
  ...save,
  objectiveProgress: save.objectiveProgress.map((progress) =>
    progress.objectiveId === objectiveId ? { ...progress, ...patch } : progress
  )
});

/**
 * Builds a save where the Act 2 partner-attention objective is complete and the Recurring
 * Contracts unlock is held through its real Act 2 reward. Every other gate uses the new-save value.
 *
 * @param save - Base save to prepare.
 * @returns A save that passes the completion and unlock gates.
 */
const withActTwoComplete = (save: SaveGame): SaveGame => {
  const attention = save.objectives.find((objective) => objective.id === ATTENTION);
  if (!attention) throw new Error("Act 2 partner-attention objective missing from test save");
  const granted = applyObjectiveUnlocks(save, attention);
  if (!granted.ok) throw new Error(granted.error);
  return patchProgress(granted.value, ATTENTION, { status: "complete" });
};

/**
 * Builds a save that passes every readiness gate.
 *
 * @returns A ready save with the trigger still locked.
 */
const readySave = (): SaveGame => {
  const base = withActTwoComplete(newSave);
  return {
    ...base,
    airline: { ...base.airline, reliability: REGIONAL_PARTNER_RELIABILITY_TARGET }
  };
};

/**
 * Lists the status of one readiness gate in an evaluation.
 *
 * @param save - Save to evaluate.
 * @param id - Gate to read.
 * @returns Whether the gate is met.
 */
const gateMet = (save: SaveGame, id: RegionalPartnerReadinessCheckId) =>
  evaluateRegionalPartnerReadiness(save).checks.find((check) => check.id === id)?.met;

/**
 * Reads the status of the trigger objective's progress record.
 *
 * @param save - Save to inspect.
 * @returns Trigger progress status, or undefined when no record exists.
 */
const triggerStatus = (save: SaveGame) =>
  save.objectiveProgress.find((progress) => progress.objectiveId === TRIGGER)?.status;

describe("Act 3 partner readiness gates", () => {
  it("reports the trigger gates as unmet in a new save, each with an actionable reason", () => {
    const readiness = evaluateRegionalPartnerReadiness(newSave);

    expect(readiness.ready).toBe(false);
    expect(readiness.checks.map((check) => check.id)).toEqual([
      "act-two-complete",
      "recurring-contracts-unlocked",
      "reliability-target"
    ]);
    expect(readiness.unmetChecks.map((check) => check.id)).toContain("act-two-complete");
    expect(readiness.unmetChecks.map((check) => check.id)).toContain(
      "recurring-contracts-unlocked"
    );
    for (const check of readiness.unmetChecks) {
      expect(check.reason.length).toBeGreaterThan(0);
    }
  });

  it("is ready only when every gate holds, and not when any single gate fails", () => {
    const ready = readySave();
    expect(evaluateRegionalPartnerReadiness(ready).ready).toBe(true);

    expect(
      evaluateRegionalPartnerReadiness(patchProgress(ready, ATTENTION, { status: "active" })).ready
    ).toBe(false);
    expect(
      evaluateRegionalPartnerReadiness({
        ...ready,
        airline: { ...ready.airline, featureUnlocks: [] }
      }).ready
    ).toBe(false);
    expect(
      evaluateRegionalPartnerReadiness({
        ...ready,
        airline: { ...ready.airline, reliability: REGIONAL_PARTNER_RELIABILITY_TARGET - 1 }
      }).ready
    ).toBe(false);
  });

  it("treats the reliability gate as inclusive at the target and exclusive below it", () => {
    const atTarget = { ...readySave(), airline: { ...readySave().airline, reliability: 85 } };
    const belowTarget = { ...readySave(), airline: { ...readySave().airline, reliability: 84 } };

    expect(gateMet(atTarget, "reliability-target")).toBe(true);
    expect(gateMet(belowTarget, "reliability-target")).toBe(false);
    const check = evaluateRegionalPartnerReadiness(belowTarget).checks.find(
      (item) => item.id === "reliability-target"
    );
    expect(check?.currentValue).toBe(84);
    expect(check?.targetValue).toBe(REGIONAL_PARTNER_RELIABILITY_TARGET);
  });

  it("counts the Recurring Contracts unlock held through the Act 2 reward as satisfying its gate", () => {
    expect(isFeatureUnlocked(readySave(), REGIONAL_PARTNER_RECURRING_CONTRACTS_UNLOCK_ID)).toBe(
      true
    );
  });
});

describe("makeRegionalPartnerTriggerAvailable", () => {
  it("refuses in a new save and explains every unmet gate, leaving the input unchanged", () => {
    const before = JSON.stringify(newSave);

    const result = makeRegionalPartnerTriggerAvailable(newSave);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected refusal");
    expect(result.error).toBe("partner-readiness-unmet");
    expect(result.readiness.unmetChecks.length).toBeGreaterThan(0);
    expect(triggerStatus(newSave)).toBe("locked");
    expect(JSON.stringify(newSave)).toBe(before);
  });

  it("makes the trigger available once every gate is met, without activating or rewarding it", () => {
    const ready = readySave();
    const storyBefore = JSON.stringify(ready.storyState);
    const unlocksBefore = JSON.stringify(ready.airline.featureUnlocks);
    const completedBefore = [...ready.objectiveState.completedObjectiveIds];

    const result = makeRegionalPartnerTriggerAvailable(ready);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(triggerStatus(result.value.save)).toBe("available");
    expect(result.value.readiness.ready).toBe(true);
    expect(result.value.save.objectiveState.activeObjectiveIds).not.toContain(TRIGGER);
    expect(result.value.save.objectiveState.completedObjectiveIds).toEqual(completedBefore);
    expect(JSON.stringify(result.value.save.storyState)).toBe(storyBefore);
    expect(JSON.stringify(result.value.save.airline.featureUnlocks)).toBe(unlocksBefore);
  });

  it("is idempotent: a second call returns the same save and stays available", () => {
    const first = makeRegionalPartnerTriggerAvailable(readySave());
    if (!first.ok) throw new Error(first.error);

    const second = makeRegionalPartnerTriggerAvailable(first.value.save);

    expect(second.ok).toBe(true);
    if (!second.ok) throw new Error(second.error);
    expect(second.value.save).toBe(first.value.save);
    expect(triggerStatus(second.value.save)).toBe("available");
  });

  it("keeps the trigger available if a gate later falls, because the offer flow owns what happens next", () => {
    const first = makeRegionalPartnerTriggerAvailable(readySave());
    if (!first.ok) throw new Error(first.error);
    const dropped = {
      ...first.value.save,
      airline: { ...first.value.save.airline, reliability: 10 }
    };

    expect(makeRegionalPartnerTriggerAvailable(dropped).ok).toBe(true);
    expect(triggerStatus(dropped)).toBe("available");
  });

  it("refuses when the trigger is no longer locked and not already available", () => {
    const active = patchProgress(readySave(), TRIGGER, { status: "active" });

    expect(makeRegionalPartnerTriggerAvailable(active)).toMatchObject({
      ok: false,
      error: "partner-trigger-not-locked"
    });
  });

  it("refuses when the trigger progress record is missing", () => {
    const ready = readySave();
    const withoutProgress = {
      ...ready,
      objectiveProgress: ready.objectiveProgress.filter(
        (progress) => progress.objectiveId !== TRIGGER
      )
    };

    expect(makeRegionalPartnerTriggerAvailable(withoutProgress)).toMatchObject({
      ok: false,
      error: "partner-trigger-progress-missing"
    });
  });

  it("refuses with an explicit error on an old save that lacks the Act 3 catalog", () => {
    const result = makeRegionalPartnerTriggerAvailable(legacySave);

    expect(result).toMatchObject({ ok: false, error: "partner-trigger-objective-missing" });
    expect(legacySave.objectives.map((objective) => objective.id)).not.toContain(TRIGGER);
  });
});

describe("Act 3 trigger is never started automatically", () => {
  it("is not made available by claiming a completed Act 2 reward, even when every gate is met", () => {
    const claimable = patchProgress(readySave(), ATTENTION, {
      status: "complete",
      completedAt: "2026-05-05T08:00:00.000-05:00"
    });

    const claimed = claimObjectiveReward(claimable, ATTENTION);

    expect(claimed.ok).toBe(true);
    if (!claimed.ok) throw new Error(claimed.error);
    expect(triggerStatus(claimed.value)).toBe("locked");
    expect(gateMet(claimed.value, "act-two-complete")).toBe(true);
  });

  it("is not made available by recording operations progress", () => {
    const result = updateObjectiveProgressFromManualOperations(readySave(), { flightOutcomes: [] });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(triggerStatus(result.value)).toBe("locked");
  });
});

describe("Act 3 gates against an old save", () => {
  it("still parses and passes relationship checks", () => {
    expect(validateSaveGameRelationships(legacySave)).toEqual([]);
  });

  it("evaluates readiness without throwing and reports the Act 2 gate as unmet", () => {
    const readiness = evaluateRegionalPartnerReadiness(legacySave);

    expect(readiness.ready).toBe(false);
    expect(readiness.unmetChecks.map((check) => check.id)).toContain("act-two-complete");
  });
});
