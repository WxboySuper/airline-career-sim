import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID,
  ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID,
  aircraftTypes,
  firstRegionalPartner,
  firstRegionalPartnerOffer,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import {
  saveGameSchema,
  type ObjectiveId,
  type ObjectiveProgress,
  type SaveGame
} from "@airline-career-sim/shared";

import { createNewAirlineSave } from "../index.js";
import { applyObjectiveUnlocks } from "./unlocks";
import {
  getRegionalPartnerOfferPanel,
  type RegionalPartnerOfferStatus
} from "./regionalPartnerOffer";
import {
  acceptRegionalPartnerOffer,
  buildFirstRegionalPartnerContract,
  declineRegionalPartnerOffer,
  REGIONAL_PARTNER_ACCEPT_DECISION_ID,
  REGIONAL_PARTNER_DECLINE_DECISION_ID
} from "./regionalPartnerDecision";
import {
  makeRegionalPartnerTriggerAvailable,
  REGIONAL_PARTNER_RELIABILITY_TARGET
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
 * Contracts unlock is held through its real Act 2 reward.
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
 * Builds a save that passes every readiness gate, with the trigger still locked.
 *
 * @returns A ready save.
 */
const readySave = (): SaveGame => {
  const base = withActTwoComplete(newSave);
  return {
    ...base,
    airline: { ...base.airline, reliability: REGIONAL_PARTNER_RELIABILITY_TARGET }
  };
};

/**
 * Reads the panel status for a save that has a panel, failing the test otherwise.
 *
 * @param save - Save to read.
 * @returns The offer status shown in the panel.
 */
const panelStatus = (save: SaveGame): RegionalPartnerOfferStatus => {
  const result = getRegionalPartnerOfferPanel(save);
  if (!result.ok) throw new Error(`expected a panel, got ${result.error}`);
  return result.value.status;
};

describe("getRegionalPartnerOfferPanel on a new save", () => {
  it("shows a locked offer with every readiness gate unmet, and does not allow review", () => {
    const result = getRegionalPartnerOfferPanel(newSave);

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.status).toBe("locked");
    expect(result.value.readiness.ready).toBe(false);
    expect(result.value.readiness.unmetChecks.map((check) => check.id)).toEqual([
      "act-two-complete",
      "recurring-contracts-unlocked"
    ]);
    expect(result.value.canOpenReview).toBe(false);
  });

  it("shows the partner and the offer terms the panel renders", () => {
    const result = getRegionalPartnerOfferPanel(newSave);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.partner.id).toBe(firstRegionalPartner.id);
    expect(result.value.offer).toBe(firstRegionalPartnerOffer);
    expect(result.value.offer.benefits.length).toBeGreaterThan(0);
    expect(result.value.offer.restrictions.length).toBeGreaterThan(0);
  });

  it("reports acceptance as unavailable while locked, with no recorded decision", () => {
    const result = getRegionalPartnerOfferPanel(newSave);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.acceptance.available).toBe(false);
    expect(result.value.acceptance.reason).toMatch(/locked/);
    expect(result.value.decision).toBeNull();
  });

  it("does not change the save it reads", () => {
    const save = readySave();
    const before = JSON.stringify(save);

    getRegionalPartnerOfferPanel(save);

    expect(JSON.stringify(save)).toBe(before);
  });
});

describe("getRegionalPartnerOfferPanel review gate", () => {
  it("allows the review once every readiness gate is met, but does not open it by itself", () => {
    const ready = readySave();

    const result = getRegionalPartnerOfferPanel(ready);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.canOpenReview).toBe(true);
    expect(result.value.status).toBe("locked");
    expect(result.value.acceptance.available).toBe(false);
    expect(result.value.acceptance.reason).toMatch(/Open the offer review/);
    expect(result.value.decision).toBeNull();
    expect(ready.objectiveProgress.find((item) => item.objectiveId === TRIGGER)?.status).toBe(
      "locked"
    );
  });

  it("stops offering the review once the explicit trigger action has opened it", () => {
    const opened = makeRegionalPartnerTriggerAvailable(readySave());
    if (!opened.ok) throw new Error(opened.error);

    const result = getRegionalPartnerOfferPanel(opened.value.save);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.status).toBe("open");
    expect(result.value.canOpenReview).toBe(false);
  });

  it("keeps the review closed when readiness is unmet, even with the trigger locked", () => {
    const withoutRecurring = {
      ...readySave(),
      airline: { ...readySave().airline, featureUnlocks: [] }
    };

    const result = getRegionalPartnerOfferPanel(withoutRecurring);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.canOpenReview).toBe(false);
    expect(result.value.readiness.unmetChecks.map((check) => check.id)).toContain(
      "recurring-contracts-unlocked"
    );
  });
});

describe("getRegionalPartnerOfferPanel status and acceptance", () => {
  it("maps an active trigger to open and a complete trigger to reviewed", () => {
    expect(panelStatus(patchProgress(readySave(), TRIGGER, { status: "active" }))).toBe("open");
    expect(panelStatus(patchProgress(readySave(), TRIGGER, { status: "complete" }))).toBe(
      "reviewed"
    );
  });

  it("allows acceptance when the offer is open or reviewed and nothing blocks it", () => {
    const opened = makeRegionalPartnerTriggerAvailable(readySave());
    if (!opened.ok) throw new Error(opened.error);
    const reviewed = patchProgress(opened.value.save, TRIGGER, { status: "complete" });

    for (const save of [opened.value.save, reviewed]) {
      const result = getRegionalPartnerOfferPanel(save);
      if (!result.ok) throw new Error(result.error);
      expect(result.value.acceptance).toEqual({ available: true, reason: null });
      expect(result.value.decision).toBeNull();
    }
  });

  it("keeps acceptance unavailable while the trigger is still locked", () => {
    const result = getRegionalPartnerOfferPanel(
      patchProgress(readySave(), TRIGGER, { status: "locked" })
    );
    if (!result.ok) throw new Error(result.error);

    expect(result.value.acceptance.available).toBe(false);
    expect(result.value.acceptance.reason).toMatch(/Open the offer review/);
  });

  it("reports the recorded decline decision and keeps acceptance final", () => {
    const opened = makeRegionalPartnerTriggerAvailable(readySave());
    if (!opened.ok) throw new Error(opened.error);
    const declined = declineRegionalPartnerOffer(opened.value.save);
    if (!declined.ok) throw new Error(declined.error.code);

    const result = getRegionalPartnerOfferPanel(declined.value);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.decision).toMatchObject({
      decision: "decline",
      id: REGIONAL_PARTNER_DECLINE_DECISION_ID,
      label: "Declined the Prairie Crest Regional partner offer",
      decidedAt: declined.value.storyState.majorDecisions[0]?.decidedAt
    });
    expect(result.value.acceptance.available).toBe(false);
    expect(result.value.acceptance.reason).toMatch(/already declined/);
  });

  it("reports the recorded accept decision and keeps acceptance final", () => {
    const opened = makeRegionalPartnerTriggerAvailable(readySave());
    if (!opened.ok) throw new Error(opened.error);
    const accepted = acceptRegionalPartnerOffer(opened.value.save);
    if (!accepted.ok) throw new Error(accepted.error.code);

    const result = getRegionalPartnerOfferPanel(accepted.value);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.decision).toMatchObject({
      decision: "accept",
      id: REGIONAL_PARTNER_ACCEPT_DECISION_ID,
      label: "Accepted the Prairie Crest Regional partner offer"
    });
    expect(result.value.decision?.decidedAt).toBeDefined();
    expect(result.value.acceptance.available).toBe(false);
    expect(result.value.acceptance.reason).toMatch(/already accepted/);
  });

  it("keeps acceptance unavailable when the partner contract already exists without a decision", () => {
    const opened = makeRegionalPartnerTriggerAvailable(readySave());
    if (!opened.ok) throw new Error(opened.error);
    const orphaned = {
      ...opened.value.save,
      contracts: [buildFirstRegionalPartnerContract()]
    };

    const result = getRegionalPartnerOfferPanel(orphaned);
    if (!result.ok) throw new Error(result.error);

    expect(result.value.acceptance.available).toBe(false);
    expect(result.value.acceptance.reason).toMatch(/already on this save/);
    expect(result.value.decision).toBeNull();
  });
});

describe("getRegionalPartnerOfferPanel failures", () => {
  it("fails for a save from before the Act 3 catalog, keeps readiness, and still loads the save", () => {
    expect(saveGameSchema.safeParse(legacySave).success).toBe(true);

    const result = getRegionalPartnerOfferPanel(legacySave);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected a failure for a legacy save");
    expect(result.error).toBe("partner-offer-objective-missing");
    expect(result.reason.length).toBeGreaterThan(0);
    expect(result.readiness.checks).toHaveLength(3);
  });

  it("fails with a repair reason when the trigger objective has no progress record", () => {
    const withoutProgress = {
      ...newSave,
      objectiveProgress: newSave.objectiveProgress.filter(
        (progress) => progress.objectiveId !== TRIGGER
      )
    };

    const result = getRegionalPartnerOfferPanel(withoutProgress);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected a failure for missing progress");
    expect(result.error).toBe("partner-offer-progress-missing");
    expect(result.reason).toMatch(/repaired/);
  });

  it("reports a failed trigger as a closed offer that can no longer be reviewed", () => {
    const result = getRegionalPartnerOfferPanel(
      patchProgress(readySave(), TRIGGER, { status: "failed" })
    );

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected a failure for a failed trigger");
    expect(result.error).toBe("partner-offer-closed");
    expect(result.reason).toMatch(/can no longer be reviewed/);
  });
});
