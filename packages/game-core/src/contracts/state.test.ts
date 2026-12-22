import { describe, expect, it } from "vitest";
import {
  actOnePrivateContractTemplates,
  aircraftTypes,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import { contractIdSchema, contractSchema } from "@airline-career-sim/shared";
import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";
import { createNewAirlineSave } from "../index.js";
import { findContract, isContractActive, listActiveContracts } from "./state.js";

const SHUTTLE_ID: ContractId = contractIdSchema.parse("contract:weekend-shuttle");
const COMMUNITY_ID: ContractId = contractIdSchema.parse("contract:community-trial-service");
const MEDICAL_ID: ContractId = contractIdSchema.parse("contract:medical-travel-support");
const UNKNOWN_ID: ContractId = contractIdSchema.parse("contract:not-in-save");

/**
 * Builds a fresh Act 1 save holding the given contracts.
 *
 * @param contracts - Contracts to place on the save.
 * @returns A save whose only contracts are the ones passed in.
 */
const saveWithContracts = (contracts: readonly Contract[]): SaveGame => ({
  ...createNewAirlineSave({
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
  }),
  contracts: [...contracts]
});

/**
 * Looks up an Act 1 private contract template and parses it, then sets its status.
 *
 * @param templateId - Template ID from the Act 1 content.
 * @param status - Status to give the contract.
 * @returns The parsed contract with the requested status.
 */
const contractWithStatus = (templateId: string, status: Contract["status"]): Contract => {
  const template = actOnePrivateContractTemplates.find((item) => item.id === templateId);
  if (!template) {
    throw new Error(`Missing Act 1 contract template: ${templateId}`);
  }
  return { ...contractSchema.parse(template), status };
};

describe("listActiveContracts", () => {
  it("lists only contracts the player has accepted", () => {
    const save = saveWithContracts([
      contractWithStatus("contract:weekend-shuttle", "offered"),
      contractWithStatus("contract:community-trial-service", "active"),
      contractWithStatus("contract:medical-travel-support", "complete")
    ]);

    expect(listActiveContracts(save).map((contract) => contract.id)).toEqual([COMMUNITY_ID]);
  });

  it("keeps the save order when several contracts are active", () => {
    const save = saveWithContracts([
      contractWithStatus("contract:medical-travel-support", "active"),
      contractWithStatus("contract:weekend-shuttle", "active")
    ]);

    expect(listActiveContracts(save).map((contract) => contract.id)).toEqual([
      MEDICAL_ID,
      SHUTTLE_ID
    ]);
  });

  it("reports no active state when the player has accepted nothing", () => {
    const save = saveWithContracts([contractWithStatus("contract:weekend-shuttle", "offered")]);

    expect(listActiveContracts(save)).toEqual([]);
  });
});

describe("isContractActive", () => {
  it("is true only for a contract the player accepted and has not finished", () => {
    const save = saveWithContracts([
      contractWithStatus("contract:weekend-shuttle", "active"),
      contractWithStatus("contract:community-trial-service", "offered")
    ]);

    expect(isContractActive(save, SHUTTLE_ID)).toBe(true);
    expect(isContractActive(save, COMMUNITY_ID)).toBe(false);
  });

  it("is false for an ID the save does not hold", () => {
    const save = saveWithContracts([contractWithStatus("contract:weekend-shuttle", "active")]);

    expect(isContractActive(save, UNKNOWN_ID)).toBe(false);
  });
});

describe("findContract", () => {
  it("returns the contract for a held ID and undefined for an unknown one", () => {
    const save = saveWithContracts([contractWithStatus("contract:weekend-shuttle", "offered")]);

    expect(findContract(save, SHUTTLE_ID)?.id).toBe(SHUTTLE_ID);
    expect(findContract(save, UNKNOWN_ID)).toBeUndefined();
  });
});
