import type { Contract, ContractId, FeatureUnlockId, SaveGame } from "@airline-career-sim/shared";
import { isFeatureUnlocked } from "../progression/unlocks";
import { findContract } from "./state";

/**
 * Every reason the player cannot accept a contract.
 *
 * Each variant carries the IDs and values a UI or API needs to explain the refusal.
 */
export type ContractAcceptanceError =
  | { code: "contract-not-found"; contractId: ContractId }
  | { code: "contract-already-active"; contractId: ContractId }
  | { code: "contract-not-offered"; contractId: ContractId; status: Contract["status"] }
  | { code: "contract-offer-expired"; contractId: ContractId; deadline: string }
  | { code: "contract-unlock-required"; contractId: ContractId; unlockId: FeatureUnlockId };

/** Result of asking the player to accept a contract. */
export type ContractAcceptanceResult =
  { ok: true; value: SaveGame } | { ok: false; error: ContractAcceptanceError };

/**
 * Refuses a contract that is already accepted or has already finished.
 *
 * @param contract - Contract the player wants to accept.
 * @returns The refusal, or undefined when the contract is still an offer.
 */
const findStatusRefusal = (contract: Contract): ContractAcceptanceError | undefined => {
  if (contract.status === "active") {
    return { code: "contract-already-active", contractId: contract.id };
  }
  if (contract.status !== "offered") {
    return { code: "contract-not-offered", contractId: contract.id, status: contract.status };
  }
  return undefined;
};

/**
 * Refuses an offer whose deadline has arrived.
 *
 * The deadline is the moment the offer closes, so a save at that exact time is already too late.
 *
 * @param save - Save state holding the current game time.
 * @param contract - Offered contract to check.
 * @returns The refusal, or undefined when the contract has no deadline or it has not arrived.
 */
const findDeadlineRefusal = (
  save: SaveGame,
  contract: Contract
): ContractAcceptanceError | undefined => {
  const { deadline } = contract;
  if (deadline === undefined || Date.parse(save.currentGameTime) < Date.parse(deadline)) {
    return undefined;
  }
  return { code: "contract-offer-expired", contractId: contract.id, deadline };
};

/**
 * Refuses a contract whose related feature unlock the airline does not hold.
 *
 * @param save - Save state to inspect.
 * @param contract - Offered contract to check.
 * @returns The refusal, or undefined when no unlock is required or the airline holds it.
 */
const findUnlockRefusal = (
  save: SaveGame,
  contract: Contract
): ContractAcceptanceError | undefined => {
  const unlockId = contract.relatedFeatureUnlockId;
  if (unlockId === undefined || isFeatureUnlocked(save, unlockId)) {
    return undefined;
  }
  return { code: "contract-unlock-required", contractId: contract.id, unlockId };
};

/**
 * Finds the first reason the player cannot accept a contract.
 *
 * Checks run in order: status, then deadline, then unlock. The first failing check wins.
 *
 * @param save - Save state to inspect.
 * @param contract - Contract the player wants to accept.
 * @returns The first refusal, or undefined when the player may accept the contract.
 */
const findRefusal = (save: SaveGame, contract: Contract): ContractAcceptanceError | undefined =>
  findStatusRefusal(contract) ??
  findDeadlineRefusal(save, contract) ??
  findUnlockRefusal(save, contract);

/**
 * Returns a contract copy with its status set to `active`.
 *
 * @param contract - Offered contract to activate.
 * @returns A new contract object. The input is not changed.
 */
const activate = (contract: Contract): Contract => ({ ...contract, status: "active" });

/**
 * Accepts an offered contract on behalf of the player.
 *
 * Pure: returns a new save with the contract's status set to `active`, and never mutates the
 * input. Acceptance changes only that contract. It spends no money, opens no routes, and
 * assigns no aircraft. Only the player calls this. Operations catch-up must never call it.
 *
 * @param save - Save state holding the contract.
 * @param contractId - ID of the offered contract the player accepts.
 * @returns The updated save on success, or a structured error with a stable code.
 */
export const acceptContract = (
  save: SaveGame,
  contractId: ContractId
): ContractAcceptanceResult => {
  const contract = findContract(save, contractId);
  if (!contract) {
    return { ok: false, error: { code: "contract-not-found", contractId } };
  }
  const refusal = findRefusal(save, contract);
  if (refusal) {
    return { ok: false, error: refusal };
  }
  return {
    ok: true,
    value: {
      ...save,
      contracts: save.contracts.map((item) => (item.id === contractId ? activate(item) : item))
    }
  };
};
