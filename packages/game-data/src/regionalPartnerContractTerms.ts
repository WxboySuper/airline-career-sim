import { partnerContractTermsSchema, type PartnerContractTerms } from "@airline-career-sim/shared";

import { firstRegionalPartner } from "./regionalPartner";
import { firstRegionalPartnerOffer } from "./regionalPartnerOffer";

/**
 * Restrictions and penalties for the first Prairie Crest partner contract.
 *
 * Wording comes from the Act 3 mechanics in `docs/CareerStoryline.md`, the partner aircraft rules
 * in `docs/Aircraft.md`, and the partner scope in `docs/VersionOneScope.md`. The reliability
 * requirement is not listed here. It is a `maintain-reliability` requirement on the contract,
 * with no target set yet.
 *
 * The docs give no penalty type or size, so the penalty leaves both unset. It is not zero.
 * This data is not placed in any save. It is a template for the contract that PARTNER-02 and
 * later slices will offer.
 */
export const firstRegionalPartnerContractTerms: PartnerContractTerms =
  partnerContractTermsSchema.parse({
    partnerId: firstRegionalPartner.id,
    offerId: firstRegionalPartnerOffer.id,
    restrictions: [
      {
        kind: "route-freedom",
        label: "Less route freedom",
        detail:
          "Partner flying limits which routes the airline can open on its own. The route set is not set yet."
      },
      {
        kind: "aircraft-control",
        label: "Aircraft control",
        detail:
          "Partner-owned or partner-financed aircraft can be limited to partner routes. Prairie Crest can also control cabin layout and branding."
      },
      {
        kind: "aircraft-at-risk",
        label: "Aircraft at risk",
        detail:
          "Partner-connected aircraft can be lost if the partnership ends. Which aircraft count as partner-connected is not set yet."
      },
      {
        kind: "partner-controlled-opportunities",
        label: "Partner-controlled opportunities",
        detail:
          "Some opportunities come from Prairie Crest, and Prairie Crest controls them. Which opportunities these are is not set yet."
      }
    ],
    penalties: [
      {
        description:
          "Missing a partner contract requirement can bring a penalty. The penalty type and size are not set yet."
      }
    ]
  });
