import { describe, expect, it } from "vitest";
import { contractIdSchema } from "@airline-career-sim/shared";
import { completeContract } from "./completion";
import { DEADLINE, FIXTURE_CONTRACT_ID, makeContract, makeSave } from "./settlementFixtures";

const TWO_REQUIREMENTS = [
  { type: "operate-route" as const, description: "Operate two flights", targetValue: 2 },
  { type: "maintain-reliability" as const, description: "Keep reliability at 80", targetValue: 80 }
];

describe("completeContract", () => {
  it("pays the declared cash, reputation, and operational trust for a met contract", () => {
    const save = makeSave([makeContract({ requirementProgress: [2] })]);

    const result = completeContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.airline.cash).toBe(112000);
    expect(result.value.financeState.currentCash).toBe(112000);
    expect(result.value.airline.reputation).toBe(41);
    expect(result.value.airline.operationalTrust).toBe(31);
    expect(result.value.contracts[0]?.status).toBe("complete");
  });

  it("records the cash reward as a contract payout tagged with the contract ID", () => {
    const save = makeSave([makeContract({ requirementProgress: [2] })]);

    const result = completeContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    const payout = result.value.financeState.transactionHistory.at(-1);
    expect(payout).toMatchObject({
      category: "contract-payout",
      amount: 12000,
      relatedContractId: FIXTURE_CONTRACT_ID,
      occurredAt: save.currentGameTime
    });
    expect(result.value.financeState.transactionHistory).toHaveLength(1);
  });

  it("pays no cash and records no transaction when the reward declares no cash", () => {
    const save = makeSave([
      makeContract({ requirementProgress: [2], rewards: { unlockIds: [], nextObjectiveIds: [] } })
    ]);

    const result = completeContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.financeState.currentCash).toBe(100000);
    expect(result.value.financeState.transactionHistory).toHaveLength(0);
    expect(result.value.airline.reputation).toBe(40);
  });

  it("refuses a contract with an unmet requirement and names that requirement", () => {
    const save = makeSave([
      makeContract({ requirements: TWO_REQUIREMENTS, requirementProgress: [2, 79] })
    ]);

    const result = completeContract(save, FIXTURE_CONTRACT_ID);

    expect(result).toEqual({
      ok: false,
      error: {
        code: "contract-requirements-unmet",
        contractId: FIXTURE_CONTRACT_ID,
        unmetRequirementIndexes: [1]
      }
    });
  });

  it("treats a requirement at exactly its target as met", () => {
    const save = makeSave([
      makeContract({ requirements: TWO_REQUIREMENTS, requirementProgress: [2, 80] })
    ]);

    expect(completeContract(save, FIXTURE_CONTRACT_ID).ok).toBe(true);
  });

  it("refuses a contract with no stored progress while requirements remain", () => {
    const save = makeSave([makeContract()]);

    expect(completeContract(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: {
        code: "contract-requirements-unmet",
        contractId: FIXTURE_CONTRACT_ID,
        unmetRequirementIndexes: [0]
      }
    });
  });

  it("refuses progress that does not line up with the requirements", () => {
    const save = makeSave([
      makeContract({ requirements: TWO_REQUIREMENTS, requirementProgress: [2] })
    ]);

    expect(completeContract(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: {
        code: "contract-progress-mismatch",
        contractId: FIXTURE_CONTRACT_ID,
        expectedLength: 2,
        actualLength: 1
      }
    });
  });

  it("pays the reward once, so a second completion is refused and cash does not move", () => {
    const first = completeContract(
      makeSave([makeContract({ requirementProgress: [2] })]),
      FIXTURE_CONTRACT_ID
    );
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const second = completeContract(first.value, FIXTURE_CONTRACT_ID);

    expect(second).toEqual({
      ok: false,
      error: {
        code: "contract-not-active",
        contractId: FIXTURE_CONTRACT_ID,
        status: "complete"
      }
    });
    expect(first.value.airline.cash).toBe(112000);
    expect(first.value.airline.reputation).toBe(41);
  });

  it("refuses an offer the player has not accepted", () => {
    const save = makeSave([makeContract({ status: "offered", requirementProgress: [2] })]);

    expect(completeContract(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: { code: "contract-not-active", contractId: FIXTURE_CONTRACT_ID, status: "offered" }
    });
  });

  it("refuses an ID the save does not hold", () => {
    const save = makeSave([makeContract({ requirementProgress: [2] })]);
    const missingId = contractIdSchema.parse("contract:not-in-save");

    expect(completeContract(save, missingId)).toEqual({
      ok: false,
      error: { code: "contract-not-found", contractId: missingId }
    });
  });

  it("refuses completion at the deadline moment", () => {
    const save = {
      ...makeSave([makeContract({ requirementProgress: [2] })]),
      currentGameTime: DEADLINE
    };

    expect(completeContract(save, FIXTURE_CONTRACT_ID)).toEqual({
      ok: false,
      error: {
        code: "contract-deadline-passed",
        contractId: FIXTURE_CONTRACT_ID,
        deadline: DEADLINE
      }
    });
  });

  it("allows completion one minute before the deadline", () => {
    const save = {
      ...makeSave([makeContract({ requirementProgress: [2] })]),
      currentGameTime: "2026-05-10T07:59:00.000-05:00"
    };

    expect(completeContract(save, FIXTURE_CONTRACT_ID).ok).toBe(true);
  });

  it("caps reputation at the top of the score range", () => {
    const base = makeSave([makeContract({ requirementProgress: [2] })]);
    const save = { ...base, airline: { ...base.airline, reputation: 100 } };

    const result = completeContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.airline.reputation).toBe(100);
  });

  it("does not change the input save", () => {
    const save = makeSave([makeContract({ requirementProgress: [2] })]);
    const snapshot = structuredClone(save);

    completeContract(save, FIXTURE_CONTRACT_ID);

    expect(save).toEqual(snapshot);
  });

  it("leaves other contracts on the save untouched", () => {
    const otherOffer = makeContract({
      id: contractIdSchema.parse("contract:other-offer"),
      status: "offered",
      requirementProgress: [0]
    });
    const save = makeSave([makeContract({ requirementProgress: [2] }), otherOffer]);

    const result = completeContract(save, FIXTURE_CONTRACT_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value.contracts[1]).toEqual(otherOffer);
  });
});
