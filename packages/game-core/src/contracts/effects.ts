import type { CashTransaction, Contract } from "@airline-career-sim/shared";

/** Lowest value a reputation or operational-trust score can hold. Matches the save schema. */
export const SCORE_MIN = 0;

/** Highest value a reputation or operational-trust score can hold. Matches the save schema. */
export const SCORE_MAX = 100;

/**
 * Money and score changes that one contract settlement applies to the save.
 *
 * Cash changes also come with the finance transactions that record them. Score changes are
 * raw deltas; the save clamps the result to the score range when they are applied.
 */
export type ContractAdjustments = {
  /** Net change to cash on hand. Negative for cash penalties. */
  cash: number;
  /** Net change to reputation before clamping. */
  reputation: number;
  /** Net change to operational trust before clamping. */
  operationalTrust: number;
  /** Finance transactions that record the cash changes, tagged with the contract ID. */
  transactions: CashTransaction[];
};

/**
 * Creates an adjustment that changes nothing.
 *
 * @returns Zero cash and score deltas with no transactions.
 */
export const emptyAdjustments = (): ContractAdjustments => ({
  cash: 0,
  reputation: 0,
  operationalTrust: 0,
  transactions: []
});

/**
 * Adds two adjustments together.
 *
 * @param left - First adjustment.
 * @param right - Second adjustment.
 * @returns A new adjustment holding the sums and the joined transaction lists.
 */
export const combineAdjustments = (
  left: ContractAdjustments,
  right: ContractAdjustments
): ContractAdjustments => ({
  cash: left.cash + right.cash,
  reputation: left.reputation + right.reputation,
  operationalTrust: left.operationalTrust + right.operationalTrust,
  transactions: [...left.transactions, ...right.transactions]
});

/**
 * Clamps a score to the range the save schema allows.
 *
 * @param value - Score after applying a reward or penalty.
 * @returns The value, held between SCORE_MIN and SCORE_MAX.
 */
export const clampScore = (value: number): number =>
  Math.min(SCORE_MAX, Math.max(SCORE_MIN, value));

/**
 * Builds one cash transaction that records a contract settlement.
 *
 * @param contract - Contract the transaction belongs to.
 * @param id - Transaction ID, unique within the save.
 * @param amount - Signed cash amount. Positive pays the player, negative charges them.
 * @param category - Finance category for the transaction.
 * @param memo - Short description shown in the finance history.
 * @param occurredAt - Game time the settlement happens.
 * @returns A cash transaction tagged with the contract ID.
 */
const contractTransaction = (
  contract: Contract,
  id: string,
  amount: number,
  category: CashTransaction["category"],
  memo: string,
  occurredAt: string
): CashTransaction => ({
  id,
  occurredAt,
  amount,
  category,
  memo,
  relatedContractId: contract.id
});

/**
 * Builds the adjustments for a contract's cash, reputation, and operational-trust rewards.
 *
 * A cash reward becomes one positive `contract-payout` transaction. Unlocks and next objectives
 * on the reward are not handled here.
 *
 * @param contract - Contract being completed.
 * @param occurredAt - Game time the reward is paid.
 * @returns The reward adjustments. Zero-valued rewards add nothing.
 */
export const buildRewardAdjustments = (
  contract: Contract,
  occurredAt: string
): ContractAdjustments => {
  const { rewards } = contract;
  const cash = rewards.cash ?? 0;
  const transactions =
    cash > 0
      ? [
          contractTransaction(
            contract,
            `${contract.id}:payout`,
            cash,
            "contract-payout",
            `Payout for ${contract.title}`,
            occurredAt
          )
        ]
      : [];
  return {
    cash,
    reputation: rewards.reputation ?? 0,
    operationalTrust: rewards.operationalTrust ?? 0,
    transactions
  };
};

/**
 * Builds the adjustments for one contract penalty.
 *
 * A cash penalty becomes one negative `penalty` transaction. Reputation and operational-trust
 * penalties lower those scores by the penalty amount.
 *
 * @param contract - Contract being failed.
 * @param penalty - Penalty to apply.
 * @param index - Position of the penalty in the contract, used to build a unique transaction ID.
 * @param occurredAt - Game time the penalty is charged.
 * @returns The penalty adjustments.
 */
const buildPenaltyAdjustment = (
  contract: Contract,
  penalty: Contract["penalties"][number],
  index: number,
  occurredAt: string
): ContractAdjustments => {
  switch (penalty.type) {
    case "cash":
      return {
        ...emptyAdjustments(),
        cash: -penalty.amount,
        transactions:
          penalty.amount > 0
            ? [
                contractTransaction(
                  contract,
                  `${contract.id}:penalty:${index}`,
                  -penalty.amount,
                  "penalty",
                  penalty.description,
                  occurredAt
                )
              ]
            : []
      };
    case "reputation":
      return { ...emptyAdjustments(), reputation: -penalty.amount };
    case "operational-trust":
      return { ...emptyAdjustments(), operationalTrust: -penalty.amount };
  }
};

/**
 * Builds the combined adjustments for every penalty on a contract.
 *
 * Each penalty is counted once, in the order the contract lists them.
 *
 * @param contract - Contract being failed.
 * @param occurredAt - Game time the penalties are charged.
 * @returns The sum of every penalty adjustment.
 */
export const buildPenaltyAdjustments = (
  contract: Contract,
  occurredAt: string
): ContractAdjustments =>
  contract.penalties.reduce<ContractAdjustments>(
    (total, penalty, index) =>
      combineAdjustments(total, buildPenaltyAdjustment(contract, penalty, index, occurredAt)),
    emptyAdjustments()
  );
