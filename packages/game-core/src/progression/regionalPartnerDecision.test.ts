import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID,
  ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID,
  aircraftTypes,
  firstRegionalPartnerContractTerms,
  sampleRoutes,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import {
  routeSchema,
  saveGameSchema,
  type ContractId,
  type ObjectiveId,
  type ObjectiveProgress,
  type Route,
  type SaveGame
} from "@airline-career-sim/shared";

import { createNewAirlineSave } from "../index.js";
import { checkPartnerRouteEligibility } from "../contracts/partnerEligibility";
import { checkPartnerContractTerms, listPartnerTermGaps } from "../contracts/partnerTerms";
import { runOperationsCatchUp } from "../catchup/run";
import { claimObjectiveReward } from "./objectiveEvents";
import { applyObjectiveUnlocks } from "./unlocks";
import {
  acceptRegionalPartnerOffer,
  buildFirstRegionalPartnerContract,
  declineRegionalPartnerOffer,
  FIRST_REGIONAL_PARTNER_CONTRACT_ID,
  REGIONAL_PARTNER_ACCEPT_DECISION_ID,
  REGIONAL_PARTNER_DECLINE_DECISION_ID
} from "./regionalPartnerDecision";
import {
  makeRegionalPartnerTriggerAvailable,
  REGIONAL_PARTNER_RELIABILITY_TARGET
} from "./regionalPartnerTrigger";

const TRIGGER = ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID as ObjectiveId;
const ATTENTION = ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID as ObjectiveId;
const CREATED_AT = "2026-05-04T08:00:00.000-05:00";
const PARTNER_ROUTE_ID = "route:prairie-crest-partner-kccy-kmcw";

const newSave = createNewAirlineSave({
  userId: "user:partner-decision-test",
  airlineName: "Cedar Valley Air",
  airlineCode: "CVA",
  founderName: "Local Founder",
  starterAirportId: startingAirportChoices[0]?.id,
  starterAircraftTypeId: aircraftTypes.find((item) => item.starterAircraft)?.id,
  simulationPaceId: "standard",
  difficulty: "standard",
  createdAt: CREATED_AT,
  currentGameTime: CREATED_AT
});

/**
 * Loads the legacy save fixture written before the Act 2 and Act 3 catalogs existed.
 *
 * @returns The parsed legacy save.
 */
const loadLegacySave = (): SaveGame =>
  saveGameSchema.parse(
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
 * Builds a save where the Act 2 partner-attention chain is done and the trigger is still locked.
 *
 * @returns A save that passes every readiness gate except the trigger itself.
 */
const readySave = (): SaveGame => {
  const attention = newSave.objectives.find((objective) => objective.id === ATTENTION);
  if (!attention) throw new Error("Act 2 partner-attention objective missing from test save");
  const granted = applyObjectiveUnlocks(newSave, attention);
  if (!granted.ok) throw new Error(granted.error);
  const complete = patchProgress(granted.value, ATTENTION, { status: "complete" });
  return {
    ...complete,
    airline: { ...complete.airline, reliability: REGIONAL_PARTNER_RELIABILITY_TARGET }
  };
};

/**
 * Builds a save where the trigger objective is available, so the player can decide.
 *
 * @returns A save with the offer open.
 */
const openSave = (): SaveGame => {
  const result = makeRegionalPartnerTriggerAvailable(readySave());
  if (!result.ok) throw new Error(`Could not open the offer: ${result.error}`);
  return result.value.save;
};

/**
 * Unwraps a successful decision result, failing the test otherwise.
 *
 * @param result - Result to unwrap.
 * @returns The updated save.
 */
const decided = (result: ReturnType<typeof acceptRegionalPartnerOffer>): SaveGame => {
  if (!result.ok) throw new Error(`Expected success, got ${JSON.stringify(result.error)}`);
  return result.value;
};

/**
 * Finds the partner contract on a save.
 *
 * @param save - Save to read.
 * @returns The partner contract, or undefined when the save has none.
 */
const partnerContractOf = (save: SaveGame) =>
  save.contracts.find((contract) => contract.id === FIRST_REGIONAL_PARTNER_CONTRACT_ID);

/**
 * Lists the ids of the story decisions on a save.
 *
 * @param save - Save to read.
 * @returns Decision ids in the order they were recorded.
 */
const decisionIds = (save: SaveGame): string[] =>
  save.storyState.majorDecisions.map((decision) => decision.id);

/**
 * Lists every non-test TypeScript file under a directory.
 *
 * @param directory - Directory to walk.
 * @returns Absolute paths of source files.
 */
const listSourceFiles = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return listSourceFiles(path);
    const isSource = entry.endsWith(".ts") && !entry.endsWith(".test.ts");
    return isSource ? [path] : [];
  });

describe("accepting the partner offer", () => {
  it("refuses while the trigger is locked and leaves the save unchanged", () => {
    const result = acceptRegionalPartnerOffer(newSave);

    expect(result).toEqual({ ok: false, error: { code: "offer-not-open", status: "locked" } });
    expect(newSave.contracts).toEqual([]);
  });

  it("records an accept story decision and creates the active partner contract", () => {
    const save = decided(acceptRegionalPartnerOffer(openSave()));

    expect(decisionIds(save)).toEqual([REGIONAL_PARTNER_ACCEPT_DECISION_ID]);
    expect(save.storyState.majorDecisions[0]?.decidedAt).toBe(CREATED_AT);
    const contract = partnerContractOf(save);
    expect(contract?.type).toBe("partner");
    expect(contract?.status).toBe("active");
    expect(contract?.partnerTerms).toEqual(firstRegionalPartnerContractTerms);
  });

  it("accepts an offer the player has already reviewed", () => {
    const reviewed = patchProgress(openSave(), TRIGGER, { status: "complete" });

    const save = decided(acceptRegionalPartnerOffer(reviewed));

    expect(partnerContractOf(save)?.status).toBe("active");
  });

  it("never mutates the input save", () => {
    const before = structuredClone(openSave());
    const input = openSave();

    acceptRegionalPartnerOffer(input);

    expect(input).toEqual(before);
  });

  it("produces a save that still passes the save schema", () => {
    const save = decided(acceptRegionalPartnerOffer(openSave()));

    expect(() => saveGameSchema.parse(save)).not.toThrow();
  });

  it("refuses a second accept with the earlier decision named", () => {
    const once = decided(acceptRegionalPartnerOffer(openSave()));

    expect(acceptRegionalPartnerOffer(once)).toEqual({
      ok: false,
      error: { code: "offer-already-decided", decision: "accept" }
    });
  });

  it("refuses to accept after declining, and records nothing new", () => {
    const declined = decided(declineRegionalPartnerOffer(openSave()));

    expect(acceptRegionalPartnerOffer(declined)).toEqual({
      ok: false,
      error: { code: "offer-already-decided", decision: "decline" }
    });
    expect(partnerContractOf(declined)).toBeUndefined();
  });

  it("refuses when a partner contract already sits on the save without a recorded decision", () => {
    const orphaned = { ...openSave(), contracts: [buildFirstRegionalPartnerContract()] };

    expect(acceptRegionalPartnerOffer(orphaned)).toEqual({
      ok: false,
      error: { code: "partner-contract-exists", contractId: FIRST_REGIONAL_PARTNER_CONTRACT_ID }
    });
  });
});

describe("declining the partner offer", () => {
  it("refuses while the trigger is locked", () => {
    expect(declineRegionalPartnerOffer(newSave)).toEqual({
      ok: false,
      error: { code: "offer-not-open", status: "locked" }
    });
  });

  it("records a decline story decision and creates no contract", () => {
    const save = decided(declineRegionalPartnerOffer(openSave()));

    expect(decisionIds(save)).toEqual([REGIONAL_PARTNER_DECLINE_DECISION_ID]);
    expect(partnerContractOf(save)).toBeUndefined();
  });

  it("refuses a second decline and any later accept", () => {
    const declined = decided(declineRegionalPartnerOffer(openSave()));

    expect(declineRegionalPartnerOffer(declined)).toEqual({
      ok: false,
      error: { code: "offer-already-decided", decision: "decline" }
    });
    expect(acceptRegionalPartnerOffer(declined).ok).toBe(false);
  });
});

describe("structured refusals for other save states", () => {
  it("refuses an old save without the Act 3 catalog and keeps it loadable", () => {
    const legacy = loadLegacySave();

    expect(acceptRegionalPartnerOffer(legacy)).toEqual({
      ok: false,
      error: { code: "catalog-missing" }
    });
    expect(declineRegionalPartnerOffer(legacy)).toEqual({
      ok: false,
      error: { code: "catalog-missing" }
    });
    expect(() => saveGameSchema.parse(legacy)).not.toThrow();
  });

  it("refuses a trigger objective that has no progress record", () => {
    const missing = {
      ...openSave(),
      objectiveProgress: openSave().objectiveProgress.filter(
        (progress) => progress.objectiveId !== TRIGGER
      )
    };

    expect(declineRegionalPartnerOffer(missing)).toEqual({
      ok: false,
      error: { code: "offer-progress-missing" }
    });
  });

  it("refuses a trigger objective that has failed", () => {
    const failed = patchProgress(openSave(), TRIGGER, { status: "failed" });

    expect(acceptRegionalPartnerOffer(failed)).toEqual({
      ok: false,
      error: { code: "offer-closed" }
    });
  });
});

describe("the partner contract created by accepting", () => {
  it("carries the first partner terms and leaves every unset figure unset", () => {
    const contract = buildFirstRegionalPartnerContract();

    expect(checkPartnerContractTerms(contract)).toEqual({ ok: true });
    expect(contract.rewards.cash).toBeUndefined();
    expect(contract.rewards.reputation).toBeUndefined();
    expect(contract.penalties).toEqual([]);
    expect(contract.deadline).toBeUndefined();
    expect(contract.partnerAircraftRequirements).toBeUndefined();
    expect(contract.requirements).toHaveLength(1);
    expect(contract.requirements[0]?.type).toBe("maintain-reliability");
    expect(contract.requirements[0]?.targetValue).toBeUndefined();
  });

  it("reports the reliability target, penalty type, and penalty size as gaps", () => {
    const gaps = listPartnerTermGaps(buildFirstRegionalPartnerContract());

    expect(gaps).toEqual([
      { code: "reliability-target-unset", requirementIndex: 0 },
      { code: "penalty-type-unset", penaltyIndex: 0 },
      { code: "penalty-amount-unset", penaltyIndex: 0 }
    ]);
  });

  it("passes the partner route check once a partner route names it", () => {
    const save = decided(acceptRegionalPartnerOffer(openSave()));
    const contract = partnerContractOf(save);
    if (!contract) throw new Error("expected the accepted partner contract");
    const route = partnerRouteFor(contract.id);
    const linked = {
      ...save,
      routes: [route],
      unlockedAirportIds: [
        ...save.unlockedAirportIds,
        route.originAirportId,
        route.destinationAirportId
      ]
    };

    const result = checkPartnerRouteEligibility(linked, contract, route.id);

    expect(result.ok).toBe(true);
  });

  it("still refuses a partner route before the offer is accepted", () => {
    const contract = buildFirstRegionalPartnerContract();
    const route = partnerRouteFor(contract.id);
    const save = { ...openSave(), routes: [route] };

    expect(
      checkPartnerRouteEligibility(save, { ...contract, status: "offered" }, route.id).ok
    ).toBe(false);
  });
});

describe("the decision is never made automatically", () => {
  it("is not made by operations catch-up", () => {
    const open = openSave();
    const save = {
      ...open,
      lastSimulatedAt: CREATED_AT,
      simulationConfig: { ...open.simulationConfig, paused: false }
    };
    const now = new Date(Date.parse(CREATED_AT) + 3 * 3_600_000).toISOString();

    const result = runOperationsCatchUp({ save, now, seed: 20260504 });

    if (!result.ok) throw new Error(result.error.message);
    expect(result.value.daysSimulated).toBeGreaterThan(0);
    expect(decisionIds(result.value.save)).toEqual([]);
    expect(partnerContractOf(result.value.save)).toBeUndefined();
  });

  it("is not made by claiming an objective reward, even the trigger's", () => {
    const reviewed = patchProgress(openSave(), TRIGGER, { status: "complete" });
    const attentionClaimed = claimObjectiveReward(reviewed, ATTENTION);
    if (!attentionClaimed.ok) throw new Error(attentionClaimed.error);
    const triggerClaimed = claimObjectiveReward(attentionClaimed.value, TRIGGER);
    if (!triggerClaimed.ok) throw new Error(triggerClaimed.error);

    expect(decisionIds(triggerClaimed.value)).toEqual([]);
    expect(partnerContractOf(triggerClaimed.value)).toBeUndefined();
  });

  it("is reached only from the decision module and the public index", () => {
    const sourceRoot = fileURLToPath(new URL("..", import.meta.url));
    const callers = listSourceFiles(sourceRoot)
      .filter((path) => !path.endsWith("regionalPartnerDecision.ts"))
      .filter((path) =>
        /acceptRegionalPartnerOffer|declineRegionalPartnerOffer/.test(readFileSync(path, "utf8"))
      )
      .map((path) => path.slice(sourceRoot.length).replaceAll("\\", "/"));

    expect(callers).toEqual(["index.ts"]);
  });
});

/**
 * Builds a partner route linked to the given contract, on a real sample route's airports.
 *
 * @param contractId - Contract the route names in `relatedContractIds`.
 * @returns A partner route that passes the route schema.
 */
const partnerRouteFor = (contractId: ContractId): Route => {
  const base = sampleRoutes[0];
  if (!base) throw new Error("sample routes are empty");
  return routeSchema.parse({
    ...base,
    id: PARTNER_ROUTE_ID,
    routeType: "partner",
    status: "active",
    relatedContractIds: [contractId]
  });
};
