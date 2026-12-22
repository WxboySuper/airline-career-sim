import {
  type RegionalPartnerOffer,
  type RegionalPartnerOfferBenefitKind,
  type RegionalPartnerOfferRestrictionKind
} from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import { firstRegionalPartner } from "./regionalPartner";
import { firstRegionalPartnerOffer } from "./regionalPartnerOffer";

/**
 * Lists the benefit kinds in an offer.
 *
 * @param offer - Offer to read.
 * @returns Benefit kinds in listed order.
 */
const benefitKinds = (offer: RegionalPartnerOffer): RegionalPartnerOfferBenefitKind[] =>
  offer.benefits.map((benefit) => benefit.kind);

/**
 * Lists the restriction kinds in an offer.
 *
 * @param offer - Offer to read.
 * @returns Restriction kinds in listed order.
 */
const restrictionKinds = (offer: RegionalPartnerOffer): RegionalPartnerOfferRestrictionKind[] =>
  offer.restrictions.map((restriction) => restriction.kind);

/**
 * Joins every player-facing string in an offer, so wording rules can check all of it at once.
 *
 * @param offer - Offer to read.
 * @returns All titles, labels, details, and open design notes as one string.
 */
const allPlayerFacingText = (offer: RegionalPartnerOffer): string =>
  [
    offer.title,
    offer.summary,
    ...offer.benefits.flatMap((benefit) => [benefit.label, benefit.detail]),
    ...offer.restrictions.flatMap((restriction) => [restriction.label, restriction.detail]),
    ...offer.openDesign
  ].join("\n");

describe("first regional partner offer", () => {
  it("is the offer from the first regional partner", () => {
    expect(firstRegionalPartnerOffer.partnerId).toBe(firstRegionalPartner.id);
  });

  it("offers every benefit the Act 3 storyline names", () => {
    expect(benefitKinds(firstRegionalPartnerOffer)).toEqual(
      expect.arrayContaining([
        "funding",
        "reputation",
        "routes",
        "aircraft-access",
        "airport-access",
        "passenger-feed"
      ])
    );
  });

  it("lists every Act 3 restriction, so the offer shows its strings as well as its help", () => {
    expect(restrictionKinds(firstRegionalPartnerOffer)).toEqual(
      expect.arrayContaining([
        "route-freedom",
        "reliability-requirements",
        "contract-penalties",
        "partner-controlled-opportunities",
        "aircraft-control",
        "aircraft-at-risk"
      ])
    );
  });

  it("states the route-freedom restriction in the same terms as the partner's stated trade", () => {
    const routeFreedom = firstRegionalPartnerOffer.restrictions.find(
      (restriction) => restriction.kind === "route-freedom"
    );
    expect(routeFreedom?.detail).toMatch(/route/i);
    expect(firstRegionalPartner.operatingProfile.relationshipTradeoff).toContain("route freedom");
  });

  it("names no money figures, because the design docs give none", () => {
    expect(allPlayerFacingText(firstRegionalPartnerOffer)).not.toMatch(/\d|[$€£]/);
  });

  it("names the unset money and penalty terms in its open design list instead of inventing them", () => {
    const openDesign = firstRegionalPartnerOffer.openDesign;
    expect(openDesign.some((item) => /amount/i.test(item))).toBe(true);
    expect(openDesign.some((item) => /penalty/i.test(item))).toBe(true);
  });
});
