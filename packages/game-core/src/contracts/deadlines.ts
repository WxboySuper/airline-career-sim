import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";

/** An active contract whose deadline has arrived. */
export type ContractDeadlineLapse = {
  /** Contract that is past its deadline. */
  contractId: ContractId;
  /** Deadline the contract missed, as stored on the contract. */
  deadline: string;
};

/**
 * Checks whether a deadline has arrived.
 *
 * The deadline is the moment the contract closes, so a save at that exact time is already past it.
 *
 * @param currentGameTime - Current game time of the save, as an ISO date-time.
 * @param deadline - Deadline as an ISO date-time.
 * @returns True when the current game time is at or after the deadline.
 */
export const isDeadlinePassed = (currentGameTime: string, deadline: string): boolean =>
  Date.parse(currentGameTime) >= Date.parse(deadline);

/**
 * Lists one contract as a lapse when it is active and its deadline has arrived.
 *
 * @param save - Save state holding the current game time.
 * @param contract - Contract to check.
 * @returns A single-item list for a lapsed active contract, otherwise an empty list.
 */
const lapseFor = (save: SaveGame, contract: Contract): ContractDeadlineLapse[] => {
  const { deadline } = contract;
  if (
    contract.status !== "active" ||
    deadline === undefined ||
    !isDeadlinePassed(save.currentGameTime, deadline)
  ) {
    return [];
  }
  return [{ contractId: contract.id, deadline }];
};

/**
 * Lists the active contracts whose deadlines have arrived.
 *
 * Pure read. The save is not changed, and nothing is completed, failed, or penalized. Call
 * `failContractAtDeadline` on a listed contract to apply the failure. Offers, finished contracts,
 * and contracts without a deadline are left out. Results keep the order they have in the save.
 *
 * @param save - Save state to inspect.
 * @returns One lapse per active contract that is at or past its deadline.
 */
export const evaluateContractDeadlines = (save: SaveGame): ContractDeadlineLapse[] =>
  save.contracts.flatMap((contract) => lapseFor(save, contract));
