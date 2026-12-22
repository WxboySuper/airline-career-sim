import { describe, expect, it } from "vitest";
import {
  actOnePrivateContractTemplates,
  aircraftTypes,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import {
  contractIdSchema,
  contractSchema,
  featureUnlockIdSchema
} from "@airline-career-sim/shared";
import type { Contract, ContractId, FeatureUnlockId, SaveGame } from "@airline-career-sim/shared";
import { createNewAirlineSave } from "../index.js";
import { acceptContract } from "./acceptance.js";
import type { ContractAcceptanceError, ContractAcceptanceResult } from "./acceptance.js";
import { isContractActive, listActiveContracts } from "./state.js";

const CURRENT_GAME_TIME = "2026-05-04T08:00:00.000-05:00";
const PRIVATE_CONTRACTS_UNLOCK: FeatureUnlockId = featureUnlockIdSchema.parse(
  "unlock:private-contracts"
);
const SHUTTLE_ID: ContractId = contractIdSchema.parse("contract:weekend-shuttle");

/**
 * Builds a fresh Act 1 save for contract tests.
 *
 * @returns A new save at the fixed test game time with no contracts or unlocks.
 */
const freshSave = (): SaveGame =>
  createNewAirlineSave({
    userId: "user:local-founder",
    airlineName: "Cedar Valley Air",
    airlineCode: "CVA",
    founderName: "Local Founder",
    starterAirportId: startingAirportChoices[0]?.id,
    starterAircraftTypeId: aircraftTypes.find((item) => item.starterAircraft)?.id,
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: CURRENT_GAME_TIME,
    currentGameTime: CURRENT_GAME_TIME
  });

/**
 * Looks up an Act 1 private contract template and parses it into a contract.
 *
 * @param templateId - Template ID from the Act 1 content.
 * @returns The parsed contract in its offered state.
 */
const templateContract = (templateId: string): Contract => {
  const template = actOnePrivateContractTemplates.find((item) => item.id === templateId);
  if (!template) {
    throw new Error(`Missing Act 1 contract template: ${templateId}`);
  }
  return contractSchema.parse(template);
};

/**
 * Builds a save that holds the given contracts and feature unlocks.
 *
 * @param contracts - Contracts the save holds.
 * @param unlockIds - Feature unlocks the airline holds. Defaults to none.
 * @returns A save with exactly these contracts and unlocks.
 */
const buildSave = (
  contracts: readonly Contract[],
  unlockIds: readonly FeatureUnlockId[] = []
): SaveGame => {
  const base = freshSave();
  return {
    ...base,
    contracts: [...contracts],
    airline: { ...base.airline, featureUnlocks: [...unlockIds] }
  };
};

/**
 * Unwraps a successful acceptance and fails the test when the result is a refusal.
 *
 * @param result - Acceptance result to unwrap.
 * @returns The updated save.
 */
const acceptedSave = (result: ContractAcceptanceResult): SaveGame => {
  if (!result.ok) {
    throw new Error(`Expected the contract to be accepted, got ${result.error.code}`);
  }
  return result.value;
};

/**
 * Unwraps a refusal and fails the test when the acceptance succeeded.
 *
 * @param result - Acceptance result to unwrap.
 * @returns The refusal error.
 */
const refusalError = (result: ContractAcceptanceResult): ContractAcceptanceError => {
  if (result.ok) {
    throw new Error("Expected the contract acceptance to be refused");
  }
  return result.error;
};

describe("acceptContract", () => {
  it("moves an offered contract the player can take to active", () => {
    const save = buildSave(
      [templateContract("contract:weekend-shuttle")],
      [PRIVATE_CONTRACTS_UNLOCK]
    );

    const accepted = acceptedSave(acceptContract(save, SHUTTLE_ID));

    expect(accepted.contracts[0]?.status).toBe("active");
    expect(accepted.contracts[0]?.id).toBe(SHUTTLE_ID);
  });

  it("leaves the input save untouched so a refused or abandoned attempt changes nothing", () => {
    const save = buildSave(
      [templateContract("contract:weekend-shuttle")],
      [PRIVATE_CONTRACTS_UNLOCK]
    );

    acceptContract(save, SHUTTLE_ID);

    expect(save.contracts[0]?.status).toBe("offered");
  });

  it("makes the accepted contract visible as active contract state", () => {
    const save = buildSave(
      [templateContract("contract:weekend-shuttle")],
      [PRIVATE_CONTRACTS_UNLOCK]
    );

    const accepted = acceptedSave(acceptContract(save, SHUTTLE_ID));

    expect(isContractActive(accepted, SHUTTLE_ID)).toBe(true);
    expect(listActiveContracts(accepted).map((contract) => contract.id)).toEqual([SHUTTLE_ID]);
  });

  it("only changes the accepted contract, leaving other offers as they were", () => {
    const shuttle = templateContract("contract:weekend-shuttle");
    const community = templateContract("contract:community-trial-service");
    const save = buildSave([shuttle, community], [PRIVATE_CONTRACTS_UNLOCK]);

    const accepted = acceptedSave(acceptContract(save, SHUTTLE_ID));

    expect(accepted.contracts[1]).toEqual(community);
  });

  it("treats acceptance as a player choice that spends no money and opens no routes", () => {
    const save = buildSave(
      [templateContract("contract:weekend-shuttle")],
      [PRIVATE_CONTRACTS_UNLOCK]
    );

    const accepted = acceptedSave(acceptContract(save, SHUTTLE_ID));

    expect(accepted.financeState).toEqual(save.financeState);
    expect(accepted.routes).toEqual(save.routes);
    expect(accepted.schedules).toEqual(save.schedules);
    expect(accepted.aircraft).toEqual(save.aircraft);
    expect(accepted.airline).toEqual(save.airline);
  });

  it("refuses a contract ID the save does not hold", () => {
    const save = buildSave([], [PRIVATE_CONTRACTS_UNLOCK]);

    const error = refusalError(acceptContract(save, SHUTTLE_ID));

    expect(error).toEqual({ code: "contract-not-found", contractId: SHUTTLE_ID });
  });

  it("refuses a contract that is already active and does not change it again", () => {
    const save = buildSave(
      [templateContract("contract:weekend-shuttle")],
      [PRIVATE_CONTRACTS_UNLOCK]
    );
    const accepted = acceptedSave(acceptContract(save, SHUTTLE_ID));

    const error = refusalError(acceptContract(accepted, SHUTTLE_ID));

    expect(error).toEqual({ code: "contract-already-active", contractId: SHUTTLE_ID });
  });

  it.each(["complete", "failed", "expired"] as const)(
    "refuses a %s contract as not offered, reporting its status",
    (status) => {
      const finished: Contract = { ...templateContract("contract:weekend-shuttle"), status };
      const save = buildSave([finished], [PRIVATE_CONTRACTS_UNLOCK]);

      const error = refusalError(acceptContract(save, SHUTTLE_ID));

      expect(error).toEqual({ code: "contract-not-offered", contractId: SHUTTLE_ID, status });
    }
  );

  it("keeps private contracts closed until the private contracts unlock is held", () => {
    const save = buildSave([templateContract("contract:weekend-shuttle")]);

    const error = refusalError(acceptContract(save, SHUTTLE_ID));

    expect(error).toEqual({
      code: "contract-unlock-required",
      contractId: SHUTTLE_ID,
      unlockId: PRIVATE_CONTRACTS_UNLOCK
    });
  });

  it("accepts the same private contract once the unlock is granted", () => {
    const locked = buildSave([templateContract("contract:weekend-shuttle")]);
    const unlocked = buildSave(
      [templateContract("contract:weekend-shuttle")],
      [PRIVATE_CONTRACTS_UNLOCK]
    );

    expect(acceptContract(locked, SHUTTLE_ID).ok).toBe(false);
    expect(acceptContract(unlocked, SHUTTLE_ID).ok).toBe(true);
  });

  it("requires the unlock for every shipped Act 1 private contract", () => {
    for (const template of actOnePrivateContractTemplates) {
      const contract = contractSchema.parse(template);
      const save = buildSave([contract]);

      const error = refusalError(acceptContract(save, contract.id));

      expect(error.code).toBe("contract-unlock-required");
    }
  });

  it("accepts a contract that declares no unlock requirement from the start", () => {
    const openContract = contractSchema.parse({
      ...templateContract("contract:weekend-shuttle"),
      relatedFeatureUnlockId: undefined
    });
    const save = buildSave([openContract]);

    expect(acceptContract(save, SHUTTLE_ID).ok).toBe(true);
  });

  it("refuses an offer whose deadline is already past", () => {
    const expired = contractSchema.parse({
      ...templateContract("contract:weekend-shuttle"),
      deadline: "2026-05-04T07:59:59.000-05:00"
    });
    const save = buildSave([expired], [PRIVATE_CONTRACTS_UNLOCK]);

    const error = refusalError(acceptContract(save, SHUTTLE_ID));

    expect(error).toEqual({
      code: "contract-offer-expired",
      contractId: SHUTTLE_ID,
      deadline: "2026-05-04T07:59:59.000-05:00"
    });
  });

  it("refuses an offer at the exact moment its deadline arrives", () => {
    const closing = contractSchema.parse({
      ...templateContract("contract:weekend-shuttle"),
      deadline: CURRENT_GAME_TIME
    });
    const save = buildSave([closing], [PRIVATE_CONTRACTS_UNLOCK]);

    expect(refusalError(acceptContract(save, SHUTTLE_ID)).code).toBe("contract-offer-expired");
  });

  it("accepts an offer while its deadline is still ahead", () => {
    const open = contractSchema.parse({
      ...templateContract("contract:weekend-shuttle"),
      deadline: "2026-05-04T09:00:00.000-05:00"
    });
    const save = buildSave([open], [PRIVATE_CONTRACTS_UNLOCK]);

    expect(acceptContract(save, SHUTTLE_ID).ok).toBe(true);
  });

  it("reports the status check before the deadline and unlock checks", () => {
    const active: Contract = {
      ...templateContract("contract:weekend-shuttle"),
      status: "active",
      deadline: "2026-05-04T07:00:00.000-05:00"
    };
    const save = buildSave([active]);

    expect(refusalError(acceptContract(save, SHUTTLE_ID)).code).toBe("contract-already-active");
  });
});
