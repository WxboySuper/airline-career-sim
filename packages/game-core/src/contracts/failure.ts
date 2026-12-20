import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";
import { isDeadlinePassed } from "./deadlines";
import { buildPenaltyAdjustments } from "./effects";
import {
  applyContractSettlement,
  findActiveContract,
  type ContractSettlementError,
  type ContractSettlementResult
} from "./settlement";

/**
 * Settles an active contract as failed and charges every penalty it lists.
 *
 * @param save - Save state holding the contract.
 * @param contract - Active contract being failed.
 * @returns A new save with penalties charged and the contract marked `failed`.
 */
const failActiveContract = (save: SaveGame, contract: Contract): SaveGame =>
  applyContractSettlement(
    save,
    contract,
    "failed",
    buildPenaltyAdjustments(contract, save.currentGameTime)
  );

/**
 * Fails an active contract on the player's decision or an explicit story rule, and charges its
 * penalties.
 *
 * Pure: returns a new save and never mutates the input. Each penalty applies once. Cash penalties
 * become `penalty` transactions tagged with the contract ID. Reputation and operational-trust
 * penalties lower those scores by the declared amounts, clamped at 0. The contract's status becomes
 * `failed`, so a second call is refused and no penalty is charged twice. Rewards are never paid.
 *
 * This call does not check the deadline. Use `failContractAtDeadline` for missed deadlines.
 * Operations catch-up must never call it unless a stop or decision rule explicitly requires it.
 *
 * @param save - Save state holding the contract.
 * @param contractId - ID of the active contract to fail.
 * @returns The updated save on success, or a structured error with a stable code.
 */
export const failContract = (save: SaveGame, contractId: ContractId): ContractSettlementResult => {
  const lookup = findActiveContract(save, contractId);
  if (!lookup.ok) {
    return lookup;
  }
  return { ok: true, value: failActiveContract(save, lookup.value) };
};

/**
 * Finds the reason an active contract cannot fail on a missed deadline yet.
 *
 * @param save - Save state holding the current game time.
 * @param contract - Active contract to check.
 * @returns A refusal when the contract has no deadline or it has not arrived, otherwise undefined.
 */
const findDeadlineFailureRefusal = (
  save: SaveGame,
  contract: Contract
): ContractSettlementError | undefined => {
  const { deadline } = contract;
  if (deadline === undefined) {
    return { code: "contract-has-no-deadline", contractId: contract.id };
  }
  if (!isDeadlinePassed(save.currentGameTime, deadline)) {
    return { code: "contract-deadline-not-reached", contractId: contract.id, deadline };
  }
  return undefined;
};

/**
 * Fails an active contract whose deadline has arrived, and charges its penalties.
 *
 * Pure: the same rules as `failContract`, with one added check. The current game time must be at
 * or after the deadline. A contract without a deadline, or one still inside its window, is refused
 * and left unchanged. Use `evaluateContractDeadlines` to find the contracts this applies to.
 *
 * @param save - Save state holding the contract.
 * @param contractId - ID of the active contract whose deadline has passed.
 * @returns The updated save on success, or a structured error with a stable code.
 */
export const failContractAtDeadline = (
  save: SaveGame,
  contractId: ContractId
): ContractSettlementResult => {
  const lookup = findActiveContract(save, contractId);
  if (!lookup.ok) {
    return lookup;
  }
  const refusal = findDeadlineFailureRefusal(save, lookup.value);
  if (refusal) {
    return { ok: false, error: refusal };
  }
  return { ok: true, value: failActiveContract(save, lookup.value) };
};
