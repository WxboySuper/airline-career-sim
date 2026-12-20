import type { Contract, ContractId, SaveGame } from "@airline-career-sim/shared";

/**
 * Finds a contract on the save by ID.
 *
 * @param save - Save state to search.
 * @param contractId - Contract ID to find.
 * @returns The contract when the save holds it, otherwise undefined.
 */
export const findContract = (save: SaveGame, contractId: ContractId): Contract | undefined =>
  save.contracts.find((contract) => contract.id === contractId);

/**
 * Lists the contracts the player has accepted and not yet finished.
 *
 * Pure read. Results keep the order they have in the save. Offered, completed, failed, and
 * expired contracts are left out.
 *
 * @param save - Save state to inspect.
 * @returns Contracts whose status is `active`.
 */
export const listActiveContracts = (save: SaveGame): Contract[] =>
  save.contracts.filter((contract) => contract.status === "active");

/**
 * Checks whether the player has accepted a contract that is still in progress.
 *
 * Returns false for offers the player has not accepted, for finished contracts, and for IDs
 * the save does not hold.
 *
 * @param save - Save state to inspect.
 * @param contractId - Contract ID to check.
 * @returns True when the contract exists and its status is `active`.
 */
export const isContractActive = (save: SaveGame, contractId: ContractId): boolean =>
  findContract(save, contractId)?.status === "active";
