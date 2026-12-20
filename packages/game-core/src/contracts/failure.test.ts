import { describe, expect, it } from "vitest";
import { contractIdSchema } from "@airline-career-sim/shared";
import type { Contract, SaveGame } from "@airline-career-sim/shared";
import { completeContract } from "./completion";
import { failContract, failContractAtDeadline } from "./failure";
import { DEADLINE, FIXTURE_CONTRACT_ID, makeContract, makeSave } from "./settlementFixtures";

const MULTI_PENALTIES: Contract["penalties"] = [
  { type: "cash", amount: 2500, description: "Missed shuttle penalty." },
  { type: "reputation", amount: 2, description: "Community trust hit." },
  { type: "operational-trust", amount: 3, description: "Missed support flight." }
];

/**
 * Returns a save whose game time is the given moment, with the fixture contract on it.
 *
 * @param currentGameTime - Game time to set on the save.
 * @param contract - Contract to place on the save.
 * @returns The fixture save at that time.
 */
const saveAt = (currentGameTime: string, contract: Contract): SaveGame => ({
  ...makeSave([contract]),
  currentGameTime
});

describe("failContract", () => {
  it("charges cash, reputation, and operational-trust penalties by their declared amounts", () => {
    const save = makeSave([makeContract({ penalties: MULTI_PENALTIES })]);

    const result = failContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.airline.cash).toBe(97500);
    expect(result.value.financeState.currentCash).toBe(97500);
    expect(result.value.airline.reputation).toBe(38);
    expect(result.value.airline.operationalTrust).toBe(27);
    expect(result.value.contracts[0]?.status).toBe("failed");
  });

  it("records the cash penalty as a penalty transaction tagged with the contract ID", () => {
    const save = makeSave([makeContract()]);

    const result = failContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.financeState.transactionHistory).toEqual([
      {
        id: `${FIXTURE_CONTRACT_ID}:penalty:0`,
        occurredAt: save.currentGameTime,
        amount: -2500,
        category: "penalty",
        memo: "Missed shuttle penalty.",
        relatedContractId: FIXTURE_CONTRACT_ID
      }
    ]);
  });

  it("never pays the reward on failure", () => {
    const save = makeSave([makeContract({ penalties: [] })]);

    const result = failContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.airline.cash).toBe(100000);
    expect(result.value.airline.reputation).toBe(40);
    expect(result.value.financeState.transactionHistory).toHaveLength(0);
    expect(result.value.contracts[0]?.status).toBe("failed");
  });

  it("charges each penalty once, so a second failure is refused and cash does not move again", () => {
    const first = failContract(
      makeSave([makeContract({ penalties: MULTI_PENALTIES })]),
      FIXTURE_CONTRACT_ID
    );
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const second = failContract(first.value, FIXTURE_CONTRACT_ID);

    expect(second).toEqual({
      ok: false,
      error: { code: "contract-not-active", contractId: FIXTURE_CONTRACT_ID, status: "failed" }
    });
    expect(first.value.airline.cash).toBe(97500);
    expect(first.value.airline.reputation).toBe(38);
    expect(first.value.airline.operationalTrust).toBe(27);
  });

  it("refuses a contract that was already completed, so its penalties never apply", () => {
    const completed = completeContract(
      makeSave([makeContract({ requirementProgress: [2] })]),
      FIXTURE_CONTRACT_ID
    );
    expect(completed.ok).toBe(true);
    if (!completed.ok) {
      return;
    }

    expect(failContract(completed.value, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: { code: "contract-not-active", contractId: FIXTURE_CONTRACT_ID, status: "complete" }
    });
  });

  it("refuses an offer the player has not accepted", () => {
    const save = makeSave([makeContract({ status: "offered" })]);

    expect(failContract(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: { code: "contract-not-active", contractId: FIXTURE_CONTRACT_ID, status: "offered" }
    });
  });

  it("refuses an ID the save does not hold", () => {
    const missingId = contractIdSchema.parse("contract:not-in-save");

    expect(failContract(makeSave([makeContract()]), missingId)).toEqual({
      ok: false,
      error: { code: "contract-not-found", contractId: missingId }
    });
  });

  it("clamps reputation at zero when the penalty is larger than the score", () => {
    const base = makeSave([
      makeContract({
        penalties: [{ type: "reputation", amount: 9, description: "Reputation hit." }]
      })
    ]);
    const save = { ...base, airline: { ...base.airline, reputation: 4 } };

    const result = failContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.airline.reputation).toBe(0);
  });

  it("skips a zero-amount cash penalty so no empty transaction is written", () => {
    const save = makeSave([
      makeContract({ penalties: [{ type: "cash", amount: 0, description: "No charge." }] })
    ]);

    const result = failContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.financeState.transactionHistory).toHaveLength(0);
    expect(result.value.airline.cash).toBe(100000);
  });

  it("does not change the input save", () => {
    const save = makeSave([makeContract({ penalties: MULTI_PENALTIES })]);
    const snapshot = structuredClone(save);

    failContract(save, FIXTURE_CONTRACT_ID);

    expect(save).toEqual(snapshot);
  });
});

describe("failContractAtDeadline", () => {
  it("fails the contract and charges its penalties once the deadline has arrived", () => {
    const save = saveAt(DEADLINE, makeContract({ penalties: MULTI_PENALTIES }));

    const result = failContractAtDeadline(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.contracts[0]?.status).toBe("failed");
    expect(result.value.airline.cash).toBe(97500);
    expect(result.value.airline.reputation).toBe(38);
  });

  it("refuses a contract whose deadline has not arrived and leaves it active", () => {
    const save = saveAt("2026-05-10T07:59:00.000-05:00", makeContract());

    expect(failContractAtDeadline(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: {
        code: "contract-deadline-not-reached",
        contractId: FIXTURE_CONTRACT_ID,
        deadline: DEADLINE
      }
    });
  });

  it("refuses a contract that has no deadline", () => {
    const save = makeSave([makeContract({ deadline: undefined })]);

    expect(failContractAtDeadline(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: { code: "contract-has-no-deadline", contractId: FIXTURE_CONTRACT_ID }
    });
  });

  it("refuses a contract that is not active even when the deadline has passed", () => {
    const save = saveAt(DEADLINE, makeContract({ status: "complete" }));

    expect(failContractAtDeadline(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: { code: "contract-not-active", contractId: FIXTURE_CONTRACT_ID, status: "complete" }
    });
  });

  it("refuses an ID the save does not hold", () => {
    const missingId = contractIdSchema.parse("contract:not-in-save");

    expect(failContractAtDeadline(makeSave([makeContract()]), missingId)).toEqual({
      ok: false,
      error: { code: "contract-not-found", contractId: missingId }
    });
  });

  it("does not change the input save", () => {
    const save = saveAt(DEADLINE, makeContract({ penalties: MULTI_PENALTIES }));
    const snapshot = structuredClone(save);

    failContractAtDeadline(save, FIXTURE_CONTRACT_ID);

    expect(save).toEqual(snapshot);
  });
});
