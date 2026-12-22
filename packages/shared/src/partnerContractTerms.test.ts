import { describe, expect, it } from "vitest";

import { contractSchema, partnerContractTermsSchema } from "./index";

/** A restriction that passes the schema. */
const ROUTE_RESTRICTION = {
  kind: "route-freedom",
  label: "Less route freedom",
  detail: "Partner flying limits which routes the airline can open on its own."
};

/** Terms that pass the schema, with one restriction and no penalties. */
const VALID_TERMS = {
  partnerId: "partner:prairie-crest",
  offerId: "offer:prairie-crest-first",
  restrictions: [ROUTE_RESTRICTION]
};

/** A minimal contract that passes the schema when partner terms are absent. */
const BASE_CONTRACT = {
  id: "contract:test-partner",
  type: "partner",
  title: "Partner feeder contract",
  client: "Prairie Crest Regional",
  sender: "Prairie Crest Regional",
  relatedAirportIds: [],
  requirements: [{ type: "maintain-reliability", description: "Keep operations reliable." }],
  rewards: { unlockIds: [], nextObjectiveIds: [] },
  penalties: [],
  status: "offered"
};

describe("partnerContractTermsSchema", () => {
  it("accepts restrictions and penalties with figures left unset", () => {
    const parsed = partnerContractTermsSchema.parse({
      ...VALID_TERMS,
      penalties: [{ description: "Penalty type and size not set yet." }]
    });

    expect(parsed.penalties[0]?.amount).toBeUndefined();
    expect(parsed.penalties[0]?.type).toBeUndefined();
  });

  it("accepts a penalty size of zero and refuses a negative one", () => {
    expect(
      partnerContractTermsSchema.safeParse({
        ...VALID_TERMS,
        penalties: [{ type: "cash", amount: 0, description: "Zero is allowed." }]
      }).success
    ).toBe(true);
    expect(
      partnerContractTermsSchema.safeParse({
        ...VALID_TERMS,
        penalties: [{ type: "cash", amount: -1, description: "Negative is not." }]
      }).success
    ).toBe(false);
  });

  it("refuses an empty restriction list, because a partner contract must restrict the airline", () => {
    expect(partnerContractTermsSchema.safeParse({ ...VALID_TERMS, restrictions: [] }).success).toBe(
      false
    );
  });

  it("refuses the same restriction kind twice in one contract", () => {
    const result = partnerContractTermsSchema.safeParse({
      ...VALID_TERMS,
      restrictions: [ROUTE_RESTRICTION, { ...ROUTE_RESTRICTION, label: "Route limits again" }]
    });

    expect(result.success).toBe(false);
  });

  it("refuses reliability and penalty kinds in the restriction list, which hold them elsewhere", () => {
    const result = partnerContractTermsSchema.safeParse({
      ...VALID_TERMS,
      restrictions: [
        {
          kind: "reliability-requirements",
          label: "Reliability requirements",
          detail: "Reliability is a requirement on the contract, not a restriction."
        }
      ]
    });

    expect(result.success).toBe(false);
  });
});

describe("contract partner terms compatibility", () => {
  it("loads a contract saved before partner terms existed, without adding the field", () => {
    const parsed = contractSchema.parse(BASE_CONTRACT);

    expect(parsed.partnerTerms).toBeUndefined();
    expect("partnerTerms" in parsed).toBe(false);
  });

  it("carries partner terms on a contract that has them", () => {
    const parsed = contractSchema.parse({ ...BASE_CONTRACT, partnerTerms: VALID_TERMS });

    expect(parsed.partnerTerms?.restrictions).toHaveLength(1);
  });
});
