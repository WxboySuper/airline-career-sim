import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";
import { buildRewardAdjustments } from "./effects";
import { isDeadlinePassed } from "./deadlines";
import {
  applyContractSettlement,
  findActiveContract,
  type ContractSettlementError,
  type ContractSettlementResult
} from "./settlement";

/**
 * Finds the requirements whose stored progress has not reached the target.
 *
 * Progress is aligned by index with the requirements. A missing target counts as 1, the same
 * default the progress updater uses for operate-route requirements.
 *
 * @param contract - Active contract to check.
 * @returns A mismatch or unmet refusal, or undefined when every requirement is met.
 */
const findRequirementRefusal = (contract: Contract): ContractSettlementError | undefined => {
  const progress = contract.requirementProgress ?? contract.requirements.map(() => 0);
  if (progress.length !== contract.requirements.length) {
    return {
      code: "contract-progress-mismatch",
      contractId: contract.id,
      expectedLength: contract.requirements.length,
      actualLength: progress.length
    };
  }
  const unmetRequirementIndexes = contract.requirements.flatMap((requirement, index) =>
    (progress[index] ?? 0) < (requirement.targetValue ?? 1) ? [index] : []
  );
  if (unmetRequirementIndexes.length === 0) {
    return undefined;
  }
  return {
    code: "contract-requirements-unmet",
    contractId: contract.id,
    unmetRequirementIndexes
  };
};

/**
 * Finds the first reason an active contract cannot be completed at the save's game time.
 *
 * Checks run in order: deadline, then requirements. The first failing check wins.
 *
 * @param save - Save state holding the current game time.
 * @param contract - Active contract the player wants to complete.
 * @returns The first refusal, or undefined when the contract may be completed.
 */
const findCompletionRefusal = (
  save: SaveGame,
  contract: Contract
): ContractSettlementError | undefined => {
  const { deadline } = contract;
  if (deadline !== undefined && isDeadlinePassed(save.currentGameTime, deadline)) {
    return { code: "contract-deadline-passed", contractId: contract.id, deadline };
  }
  return findRequirementRefusal(contract);
};

/**
 * Completes an active contract whose requirements are all met, and pays its rewards.
 *
 * Pure: returns a new save and never mutates the input. The cash reward is one `contract-payout`
 * transaction tagged with the contract ID. Reputation and operational trust rise by the declared
 * amounts, clamped to 0 through 100. The contract's status becomes `complete`, so a second call
 * is refused and the reward is not paid twice.
 *
 * Refused when the contract is missing, not active, past its deadline, has stored progress of
 * the wrong length, or has a requirement below its target. Unlocks and next objectives on the
 * reward are not applied here. Only the player's decision should call this. Operations catch-up
 * must never call it.
 *
 * @param save - Save state holding the contract.
 * @param contractId - ID of the active contract to complete.
 * @returns The updated save on success, or a structured error with a stable code.
 */
export const completeContract = (
  save: SaveGame,
  contractId: ContractId
): ContractSettlementResult => {
  const lookup = findActiveContract(save, contractId);
  if (!lookup.ok) {
    return lookup;
  }
  const refusal = findCompletionRefusal(save, lookup.value);
  if (refusal) {
    return { ok: false, error: refusal };
  }
  const adjustments = buildRewardAdjustments(lookup.value, save.currentGameTime);
  return {
    ok: true,
    value: applyContractSettlement(save, lookup.value, "complete", adjustments)
  };
};
