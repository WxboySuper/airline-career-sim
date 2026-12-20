import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";

import {
  buildContractOperationsContext,
  nextContractRequirementProgress,
  type ContractOperationsContext,
  type ContractOperationsInput
} from "./requirementProgress";

/**
 * Reason a contract's stored requirement progress cannot be advanced safely.
 *
 * The stored array is aligned by index with the contract's requirements. A length mismatch
 * means the stored values no longer match the requirements, so the update stops instead of
 * guessing which value belongs to which requirement.
 */
export type ContractProgressError = {
  code: "contract-progress-mismatch";
  contractId: ContractId;
  expectedLength: number;
  actualLength: number;
};

/** Result of advancing active contract requirements from simulated operations. */
export type ContractProgressResult =
  { ok: true; value: SaveGame } | { ok: false; error: ContractProgressError };

/** Internal result for one contract. */
type ContractStepResult =
  { ok: true; value: Contract } | { ok: false; error: ContractProgressError };

/**
 * Reads a contract's stored requirement progress, or zeros when none is stored yet.
 *
 * @param contract - Contract whose progress is read.
 * @returns One progress value per requirement, aligned by index.
 */
const readStoredProgress = (contract: Contract): number[] =>
  contract.requirementProgress ?? contract.requirements.map(() => 0);

/**
 * Advances every requirement on one active contract. Contracts that are not active are returned
 * unchanged.
 *
 * @param contract - Contract to advance.
 * @param context - Operations facts for the update.
 * @returns The advanced contract, or a mismatch error when stored progress has the wrong length.
 */
const advanceContract = (
  contract: Contract,
  context: ContractOperationsContext
): ContractStepResult => {
  if (contract.status !== "active") {
    return { ok: true, value: contract };
  }
  const storedProgress = readStoredProgress(contract);
  if (storedProgress.length !== contract.requirements.length) {
    return {
      ok: false,
      error: {
        code: "contract-progress-mismatch",
        contractId: contract.id,
        expectedLength: contract.requirements.length,
        actualLength: storedProgress.length
      }
    };
  }
  const requirementProgress = contract.requirements.map((requirement, index) =>
    nextContractRequirementProgress(requirement, storedProgress[index] ?? 0, context)
  );
  return { ok: true, value: { ...contract, requirementProgress } };
};

/**
 * Advances every contract in the save, stopping at the first mismatch so no partial update
 * escapes.
 *
 * @param save - Save state holding the contracts.
 * @param context - Operations facts for the update.
 * @returns The save with advanced contracts, or the first mismatch error.
 */
const advanceAllContracts = (
  save: SaveGame,
  context: ContractOperationsContext
): ContractProgressResult => {
  const contracts: Contract[] = [];
  for (const contract of save.contracts) {
    const step = advanceContract(contract, context);
    if (!step.ok) {
      return step;
    }
    contracts.push(step.value);
  }
  return { ok: true, value: { ...save, contracts } };
};

/**
 * Advances requirement progress on active contracts from one day's simulated operations.
 *
 * Operated flights on a contract's route advance `operate-route` requirements, and the lowest
 * daily reliability percentage sets `maintain-reliability` requirements. Reliability is the
 * shared operated share rounded down, and each target caps progress.
 * Requirement types the operations cannot measure yet are left alone.
 *
 * Operated flights add to progress, so call this once per simulated day. Pass both flight outcomes
 * and the daily report in one input when they describe the same date. The function is pure: it never
 * mutates the input save, and it never completes, fails, rewards, or penalizes a contract. Only
 * active contracts change.
 *
 * @param save - Save state after the simulated operations have been applied.
 * @param input - Flight outcomes and/or a daily operations report for the simulated operations.
 * @returns The updated save, or a structured error when stored progress is inconsistent.
 */
export const updateContractProgressFromOperations = (
  save: SaveGame,
  input: ContractOperationsInput
): ContractProgressResult => advanceAllContracts(save, buildContractOperationsContext(save, input));
