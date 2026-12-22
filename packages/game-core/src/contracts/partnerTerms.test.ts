import {
  contractSchema,
  type Contract,
  type PartnerContractTerms
} from "@airline-career-sim/shared";
import { firstRegionalPartnerContractTerms } from "@airline-career-sim/game-data";
import { describe, expect, it } from "vitest";

import { checkPartnerContractTerms, listPartnerTermGaps } from "./partnerTerms";
import { makeContract } from "./settlementFixtures";

/** Restriction and penalty terms that set every figure the design has set. */
const COMPLETE_TERMS: PartnerContractTerms = {
  partnerId: firstRegionalPartnerContractTerms.partnerId,
  offerId: firstRegionalPartnerContractTerms.offerId,
  restrictions: [
    {
      kind: "route-freedom",
      label: "Less route freedom",
      detail: "Partner flying limits which routes the airline can open on its own."
    }
  ],
  penalties: [
    {
      type: "reputation",
      amount: 2,
      description: "Missing a partner requirement costs reputation."
    }
  ]
};

/**
 * Builds a partner contract with the given terms and a reliability requirement with the given target.
 *
 * @param partnerTerms - Terms to attach, or undefined for none.
 * @param targetValue - Reliability target, or undefined for an unset target.
 * @returns A parsed contract, so the fixture passes the same schema as saves.
 */
const partnerContract = (
  partnerTerms: PartnerContractTerms | undefined,
  targetValue?: number
): Contract =>
  contractSchema.parse({
    ...makeContract({
      type: "partner",
      requirements: [
        { type: "maintain-reliability", description: "Keep operations reliable.", targetValue }
      ]
    }),
    partnerTerms
  });

describe("checkPartnerContractTerms", () => {
  it("accepts a partner contract that carries partner terms", () => {
    expect(checkPartnerContractTerms(partnerContract(COMPLETE_TERMS))).toEqual({ ok: true });
  });

  it("refuses a partner contract with no partner terms, so the restrictions cannot go missing", () => {
    const contract = partnerContract(undefined);

    expect(checkPartnerContractTerms(contract)).toEqual({
      ok: false,
      error: { code: "partner-terms-missing", contractId: contract.id }
    });
  });

  it("refuses partner terms attached to a non-partner contract", () => {
    const contract = contractSchema.parse({
      ...makeContract({ type: "private" }),
      partnerTerms: COMPLETE_TERMS
    });

    expect(checkPartnerContractTerms(contract)).toEqual({
      ok: false,
      error: {
        code: "partner-terms-on-non-partner-contract",
        contractId: contract.id,
        contractType: "private"
      }
    });
  });

  it("passes a non-partner contract with no terms, so saves written before this model still load", () => {
    const contract = contractSchema.parse(makeContract({ type: "operational" }));

    expect(contract.partnerTerms).toBeUndefined();
    expect(checkPartnerContractTerms(contract)).toEqual({ ok: true });
  });
});

describe("listPartnerTermGaps", () => {
  it("reports an unset reliability target, and never invents one", () => {
    expect(listPartnerTermGaps(partnerContract(COMPLETE_TERMS))).toEqual([
      { code: "reliability-target-unset", requirementIndex: 0 }
    ]);
  });

  it("reports nothing for a reliability target that is set", () => {
    expect(listPartnerTermGaps(partnerContract(COMPLETE_TERMS, 85))).toEqual([]);
  });

  it("does not report a missing target for requirement types that have a default target", () => {
    const contract = contractSchema.parse({
      ...makeContract({
        type: "partner",
        requirements: [{ type: "operate-route", description: "Fly the partner route." }]
      }),
      partnerTerms: COMPLETE_TERMS
    });

    expect(listPartnerTermGaps(contract)).toEqual([]);
  });

  it("reports an unset penalty type and an unset penalty size separately", () => {
    const contract = partnerContract(
      {
        ...COMPLETE_TERMS,
        penalties: [{ description: "Penalty type and size not set." }]
      },
      85
    );

    expect(listPartnerTermGaps(contract)).toEqual([
      { code: "penalty-type-unset", penaltyIndex: 0 },
      { code: "penalty-amount-unset", penaltyIndex: 0 }
    ]);
  });

  it("treats a penalty of zero as set, not unset", () => {
    const contract = partnerContract(
      {
        ...COMPLETE_TERMS,
        penalties: [{ type: "cash", amount: 0, description: "Zero is a figure." }]
      },
      85
    );

    expect(listPartnerTermGaps(contract)).toEqual([]);
  });

  it("reports nothing for a contract with no partner terms and no reliability requirement", () => {
    expect(
      listPartnerTermGaps(contractSchema.parse(makeContract({ type: "operational" })))
    ).toEqual([]);
  });
});

describe("first regional partner contract terms", () => {
  it("covers every restriction the partner offer names for a contract", () => {
    expect(firstRegionalPartnerContractTerms.restrictions.map((item) => item.kind)).toEqual(
      expect.arrayContaining([
        "route-freedom",
        "aircraft-control",
        "aircraft-at-risk",
        "partner-controlled-opportunities"
      ])
    );
  });

  it("leaves every penalty figure unset rather than inventing one", () => {
    const contract = partnerContract(firstRegionalPartnerContractTerms, undefined);

    expect(listPartnerTermGaps(contract)).toEqual(
      expect.arrayContaining([
        { code: "reliability-target-unset", requirementIndex: 0 },
        { code: "penalty-type-unset", penaltyIndex: 0 },
        { code: "penalty-amount-unset", penaltyIndex: 0 }
      ])
    );
    expect(
      firstRegionalPartnerContractTerms.penalties.every((penalty) => penalty.amount === undefined)
    ).toBe(true);
  });

  it("uses no digits or currency symbols in player-facing wording", () => {
    const text = [
      ...firstRegionalPartnerContractTerms.restrictions.flatMap((item) => [
        item.label,
        item.detail
      ]),
      ...firstRegionalPartnerContractTerms.penalties.map((penalty) => penalty.description)
    ].join("\n");

    expect(text).not.toMatch(/[0-9$€£¥]/);
  });
});
