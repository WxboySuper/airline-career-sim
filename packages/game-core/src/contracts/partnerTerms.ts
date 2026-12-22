import type { Contract, ContractId } from "@airline-career-sim/shared";

/**
 * Reason a contract's partner terms do not fit its type.
 *
 * - `partner-terms-missing`: a `partner` contract has no restrictions or penalties attached.
 * - `partner-terms-on-non-partner-contract`: restrictions are attached to a contract that is not
 *   a `partner` contract.
 */
export type PartnerTermsError =
  | { code: "partner-terms-missing"; contractId: ContractId }
  | {
      code: "partner-terms-on-non-partner-contract";
      contractId: ContractId;
      contractType: Contract["type"];
    };

/** Result of checking that a contract's partner terms match its type. */
export type PartnerTermsCheck = { ok: true } | { ok: false; error: PartnerTermsError };

/**
 * A term the design has not set yet. Gaps are facts for the UI to show, not errors: the contract
 * stays valid and the figure stays unset until the design sets it.
 *
 * - `reliability-target-unset`: a `maintain-reliability` requirement has no target percentage.
 * - `penalty-type-unset`: a penalty has no type (cash, reputation, or operational trust).
 * - `penalty-amount-unset`: a penalty has no size.
 */
export type PartnerTermGap =
  | { code: "reliability-target-unset"; requirementIndex: number }
  | { code: "penalty-type-unset"; penaltyIndex: number }
  | { code: "penalty-amount-unset"; penaltyIndex: number };

/**
 * Checks that a `partner` contract has partner terms, and that only partner contracts have them.
 *
 * Non-partner contracts with no terms pass. Saves written before partner terms existed contain
 * no such terms, so they pass here too.
 *
 * @param contract - Contract to check. It is not changed.
 * @returns Success, or the first mismatch between the contract's type and its partner terms.
 */
export const checkPartnerContractTerms = (contract: Contract): PartnerTermsCheck => {
  const hasTerms = contract.partnerTerms !== undefined;
  if (contract.type === "partner" && !hasTerms) {
    return { ok: false, error: { code: "partner-terms-missing", contractId: contract.id } };
  }
  if (contract.type !== "partner" && hasTerms) {
    return {
      ok: false,
      error: {
        code: "partner-terms-on-non-partner-contract",
        contractId: contract.id,
        contractType: contract.type
      }
    };
  }
  return { ok: true };
};

/**
 * Lists the requirement and penalty figures the design has not set for one contract.
 *
 * Only a reliability requirement needs a target here. Other requirement types already fall back
 * to a default target in the progress engine, so they are not listed.
 *
 * @param contract - Contract to inspect. It is not changed.
 * @returns Gaps in requirement order, then penalty order. Empty when the contract has no unset
 * figures.
 */
export const listPartnerTermGaps = (contract: Contract): PartnerTermGap[] => {
  const requirementGaps: PartnerTermGap[] = [];
  contract.requirements.forEach((requirement, requirementIndex) => {
    if (requirement.type === "maintain-reliability" && requirement.targetValue === undefined) {
      requirementGaps.push({ code: "reliability-target-unset", requirementIndex });
    }
  });
  const penalties = contract.partnerTerms?.penalties ?? [];
  const penaltyGaps = penalties.flatMap((penalty, penaltyIndex): PartnerTermGap[] => [
    ...(penalty.type === undefined ? [{ code: "penalty-type-unset" as const, penaltyIndex }] : []),
    ...(penalty.amount === undefined
      ? [{ code: "penalty-amount-unset" as const, penaltyIndex }]
      : [])
  ]);
  return [...requirementGaps, ...penaltyGaps];
};
