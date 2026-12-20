import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";
import { clampScore, type ContractAdjustments } from "./effects";
import type { ContractProgressError } from "./progress";
import { findContract } from "./state";

/**
 * Every reason a contract cannot be completed or failed.
 *
 * Each variant carries the IDs and values a UI or API needs to explain the refusal. Settlement
 * stops at the first failing check, and the save is not changed.
 */
export type ContractSettlementError =
  | { code: "contract-not-found"; contractId: ContractId }
  | { code: "contract-not-active"; contractId: ContractId; status: Contract["status"] }
  | {
      code: "contract-requirements-unmet";
      contractId: ContractId;
      unmetRequirementIndexes: number[];
    }
  | { code: "contract-deadline-passed"; contractId: ContractId; deadline: string }
  | { code: "contract-deadline-not-reached"; contractId: ContractId; deadline: string }
  | { code: "contract-has-no-deadline"; contractId: ContractId }
  | ContractProgressError;

/** Result of completing or failing a contract. */
export type ContractSettlementResult =
  { ok: true; value: SaveGame } | { ok: false; error: ContractSettlementError };

/** Result of looking up a contract that must be active before it can be settled. */
export type ActiveContractLookup =
  { ok: true; value: Contract } | { ok: false; error: ContractSettlementError };

/**
 * Finds a contract and checks that the player has accepted it and it is still in progress.
 *
 * @param save - Save state to search.
 * @param contractId - ID of the contract to settle.
 * @returns The active contract, or a refusal when it is missing or not active.
 */
export const findActiveContract = (
  save: SaveGame,
  contractId: ContractId
): ActiveContractLookup => {
  const contract = findContract(save, contractId);
  if (!contract) {
    return { ok: false, error: { code: "contract-not-found", contractId } };
  }
  if (contract.status !== "active") {
    return {
      ok: false,
      error: { code: "contract-not-active", contractId, status: contract.status }
    };
  }
  return { ok: true, value: contract };
};

/**
 * Writes a settlement to the save: applies cash, reputation, and operational-trust changes, and
 * sets the contract's final status.
 *
 * Cash moves on both `airline.cash` and `financeState.currentCash`, which the save keeps in step.
 * Scores are clamped to the schema range. Transactions are appended to the finance history.
 *
 * @param save - Save state to change.
 * @param contract - Active contract being settled.
 * @param status - Final status, `complete` or `failed`.
 * @param adjustments - Money and score changes to apply.
 * @returns A new save. The input is not changed.
 */
export const applyContractSettlement = (
  save: SaveGame,
  contract: Contract,
  status: Extract<Contract["status"], "complete" | "failed">,
  adjustments: ContractAdjustments
): SaveGame => ({
  ...save,
  airline: {
    ...save.airline,
    cash: save.airline.cash + adjustments.cash,
    reputation: clampScore(save.airline.reputation + adjustments.reputation),
    operationalTrust: clampScore(save.airline.operationalTrust + adjustments.operationalTrust)
  },
  financeState: {
    ...save.financeState,
    currentCash: save.financeState.currentCash + adjustments.cash,
    transactionHistory: [...save.financeState.transactionHistory, ...adjustments.transactions]
  },
  contracts: save.contracts.map((item) => (item.id === contract.id ? { ...item, status } : item))
});
