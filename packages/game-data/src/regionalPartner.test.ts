import { regionalPartnerSchema } from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import { firstRegionalPartner } from "./regionalPartner";
import { reviewedAirports } from "./reviewedAirportCatalog";

describe("first regional partner data", () => {
  it("is based at an airport the game can actually use", () => {
    expect(reviewedAirports.map((airport) => airport.id)).toContain(
      firstRegionalPartner.homeAirportId
    );
  });

  it("states the Act 3 trade: credibility in exchange for route freedom", () => {
    expect(firstRegionalPartner.operatingProfile.relationshipTradeoff).toContain("credibility");
    expect(firstRegionalPartner.operatingProfile.relationshipTradeoff).toContain("route freedom");
  });

  it("rejects malformed codes and unmodeled mechanics", () => {
    expect(regionalPartnerSchema.safeParse({ ...firstRegionalPartner, code: "NS" }).success).toBe(
      false
    );
    expect(
      regionalPartnerSchema.safeParse({ ...firstRegionalPartner, offerPanel: true }).success
    ).toBe(false);
  });
});
