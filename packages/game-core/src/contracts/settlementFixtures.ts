import { aircraftTypes, starterAirports } from "@airline-career-sim/game-data";
import {
  aircraftTypeIdSchema,
  contractIdSchema,
  contractSchema,
  userIdSchema
} from "@airline-career-sim/shared";
import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";
import { createNewAirlineSave } from "../index.js";

/**
 * Test-only fixtures for contract settlement tests. Not exported from the package index.
 */

/** Game time every fixture save starts at. */
export const SAVE_TIME = "2026-05-04T08:00:00.000-05:00";

/** Deadline on the base fixture contract, after the save time. */
export const DEADLINE = "2026-05-10T08:00:00.000-05:00";

/** ID of the base fixture contract. */
export const FIXTURE_CONTRACT_ID: ContractId = contractIdSchema.parse("contract:test-shuttle");

/**
 * Base fixture contract: active, one operate-route requirement at 2 flights, a 12000 cash reward
 * with +1 reputation and +1 operational trust, and one 2500 cash penalty.
 */
const BASE_CONTRACT: Contract = contractSchema.parse({
  id: FIXTURE_CONTRACT_ID,
  type: "private",
  title: "Test shuttle",
  client: "Test client",
  sender: "Test sender",
  requirements: [{ type: "operate-route", description: "Operate two flights", targetValue: 2 }],
  rewards: { cash: 12000, reputation: 1, operationalTrust: 1 },
  penalties: [{ type: "cash", amount: 2500, description: "Missed shuttle penalty." }],
  deadline: DEADLINE,
  status: "active"
});

/**
 * Builds a fixture contract from the base contract with some fields replaced.
 *
 * @param overrides - Fields to replace on the base contract.
 * @returns A parsed contract.
 */
export const makeContract = (overrides: Partial<Contract> = {}): Contract => ({
  ...BASE_CONTRACT,
  ...overrides
});

/**
 * Looks up the starter aircraft type ID in the game data.
 *
 * @returns The starter aircraft type ID, or undefined when the data has none.
 */
const starterAircraftTypeId = () => {
  const starter = aircraftTypes.find((item) => item.starterAircraft);
  return starter ? aircraftTypeIdSchema.parse(starter.id) : undefined;
};

/**
 * Builds a fresh Act 1 save at the fixture time, holding the given contracts.
 *
 * @param contracts - Contracts to place on the save.
 * @returns A save with cash 100000, reputation 40, and operational trust 30.
 */
export const makeSave = (contracts: readonly Contract[]): SaveGame => {
  const base = createNewAirlineSave({
    userId: userIdSchema.parse("user:local-founder"),
    airlineName: "Cedar Valley Air",
    airlineCode: "CVA",
    founderName: "Local Founder",
    starterAirportId: starterAirports[0]?.id,
    starterAircraftTypeId: starterAircraftTypeId(),
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: SAVE_TIME,
    currentGameTime: SAVE_TIME
  });
  return {
    ...base,
    airline: { ...base.airline, cash: 100000, reputation: 40, operationalTrust: 30 },
    financeState: { ...base.financeState, currentCash: 100000 },
    contracts: [...contracts]
  };
};
