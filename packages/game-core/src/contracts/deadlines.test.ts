import { describe, expect, it } from "vitest";
import { contractIdSchema } from "@airline-career-sim/shared";
import type { Contract, SaveGame } from "@airline-career-sim/shared";
import { failContractAtDeadline } from "./failure";
import { evaluateContractDeadlines } from "./deadlines";
import { DEADLINE, FIXTURE_CONTRACT_ID, makeContract, makeSave } from "./settlementFixtures";

const LATE_TIME = "2026-05-12T08:00:00.000-05:00";

/**
 * Builds a fixture contract with its own ID and deadline.
 *
 * @param id - Contract ID to give the contract.
 * @param overrides - Other fields to replace on the contract.
 * @returns A parsed contract.
 */
const namedContract = (id: string, overrides: Partial<Contract>): Contract =>
  makeContract({ id: contractIdSchema.parse(id), ...overrides });

/**
 * Places contracts on a fixture save at the given game time.
 *
 * @param currentGameTime - Game time to set on the save.
 * @param contracts - Contracts to place on the save.
 * @returns The fixture save.
 */
const saveWith = (currentGameTime: string, contracts: Contract[]): SaveGame => ({
  ...makeSave(contracts),
  currentGameTime
});

describe("evaluateContractDeadlines", () => {
  it("lists active contracts whose deadline has arrived, in save order", () => {
    const save = saveWith(LATE_TIME, [
      namedContract("contract:late-one", { deadline: DEADLINE }),
      namedContract("contract:still-open", { deadline: "2026-05-20T08:00:00.000-05:00" }),
      namedContract("contract:late-two", { deadline: "2026-05-11T08:00:00.000-05:00" })
    ]);

    expect(evaluateContractDeadlines(save)).toEqual([
      { contractId: contractIdSchema.parse("contract:late-one"), deadline: DEADLINE },
      {
        contractId: contractIdSchema.parse("contract:late-two"),
        deadline: "2026-05-11T08:00:00.000-05:00"
      }
    ]);
  });

  it("counts a contract at the exact deadline moment as lapsed", () => {
    const save = saveWith(DEADLINE, [makeContract()]);

    expect(evaluateContractDeadlines(save)).toEqual([
      { contractId: FIXTURE_CONTRACT_ID, deadline: DEADLINE }
    ]);
  });

  it("does not list a contract one minute before its deadline", () => {
    const save = saveWith("2026-05-10T07:59:00.000-05:00", [makeContract()]);

    expect(evaluateContractDeadlines(save)).toEqual([]);
  });

  it("leaves out offers, finished contracts, and contracts without a deadline", () => {
    const save = saveWith(LATE_TIME, [
      namedContract("contract:offer", { status: "offered" }),
      namedContract("contract:done", { status: "complete" }),
      namedContract("contract:failed", { status: "failed" }),
      namedContract("contract:open-ended", { deadline: undefined })
    ]);

    expect(evaluateContractDeadlines(save)).toEqual([]);
  });

  it("returns an empty list for a save with no contracts", () => {
    expect(evaluateContractDeadlines(saveWith(LATE_TIME, []))).toEqual([]);
  });

  it("does not change the save, so a listed contract stays active until a failure is applied", () => {
    const save = saveWith(LATE_TIME, [makeContract()]);
    const snapshot = structuredClone(save);

    const lapses = evaluateContractDeadlines(save);

    expect(save).toEqual(snapshot);
    expect(lapses).toHaveLength(1);
    expect(save.contracts[0]?.status).toBe("active");
  });

  it("lists exactly the contracts that failContractAtDeadline accepts", () => {
    const save = saveWith(LATE_TIME, [
      namedContract("contract:late", { deadline: DEADLINE }),
      namedContract("contract:open", { deadline: "2026-05-20T08:00:00.000-05:00" })
    ]);

    for (const lapse of evaluateContractDeadlines(save)) {
      expect(failContractAtDeadline(save, lapse.contractId).ok).toBe(true);
    }
    expect(failContractAtDeadline(save, contractIdSchema.parse("contract:open")).ok).toBe(false);
  });
});
