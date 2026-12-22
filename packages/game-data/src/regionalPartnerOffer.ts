import { regionalPartnerOfferSchema, type RegionalPartnerOffer } from "@airline-career-sim/shared";

import { firstRegionalPartner } from "./regionalPartner";

/**
 * The first partnership offer from Prairie Crest Regional, shown in the Act 3 offer panel.
 *
 * Benefits and restrictions come from the Act 3 mechanics in `docs/CareerStoryline.md`, the
 * partner aircraft structures in `docs/Aircraft.md`, and the partner scope in
 * `docs/VersionOneScope.md`. The docs give no money amounts, feed volumes, or penalty sizes, so
 * the offer does not invent them. Each unset term is named in `openDesign` instead.
 *
 * This is wording only. Nothing here accepts the offer or records a decision.
 */
export const firstRegionalPartnerOffer: RegionalPartnerOffer = regionalPartnerOfferSchema.parse({
  id: "offer:prairie-crest-first",
  partnerId: firstRegionalPartner.id,
  title: "Prairie Crest partnership offer",
  summary:
    "Prairie Crest Regional offers a regional partnership. The airline can grow faster with its help, but the help comes with strings.",
  benefits: [
    {
      kind: "funding",
      label: "Partner funding",
      detail:
        "Prairie Crest provides money, along with guaranteed revenue or subsidies. The amounts and terms are not set yet."
    },
    {
      kind: "reputation",
      label: "Credibility and reputation",
      detail:
        "A Prairie Crest partnership gives the airline credibility and a reputation boost. The size of the boost is not set yet."
    },
    {
      kind: "routes",
      label: "Better routes",
      detail:
        "Prairie Crest can open routes the airline cannot reach alone. Which routes it opens is not set yet."
    },
    {
      kind: "aircraft-access",
      label: "Aircraft access",
      detail:
        "Prairie Crest can supply aircraft through partner-owned, partner-financed, or player-owned arrangements. Each arrangement sets who owns, pays for, and controls the aircraft."
    },
    {
      kind: "airport-access",
      label: "Airport access",
      detail:
        "The partnership opens airports the airline could not use on its own. The airport list is not set yet."
    },
    {
      kind: "passenger-feed",
      label: "Passenger feed",
      detail:
        "Prairie Crest sends passengers to the airline's flights. The feed volume is not set yet."
    }
  ],
  restrictions: [
    {
      kind: "route-freedom",
      label: "Less route freedom",
      detail: "Partner flying limits which routes the airline can open on its own."
    },
    {
      kind: "reliability-requirements",
      label: "Reliability requirements",
      detail:
        "Prairie Crest expects dependable operations, and partner contracts can set reliability requirements. The required level is not set yet."
    },
    {
      kind: "contract-penalties",
      label: "Contract penalties",
      detail:
        "Missing a partner contract requirement can bring a penalty. The penalty size is not set yet."
    },
    {
      kind: "partner-controlled-opportunities",
      label: "Partner-controlled opportunities",
      detail: "Some opportunities come from Prairie Crest, and Prairie Crest controls them."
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
      detail: "Partner-connected aircraft can be lost if the partnership ends."
    }
  ],
  openDesign: [
    "Funding amounts, payment timing, and the form of any guaranteed revenue or subsidy. The docs give no figures.",
    "Size of the reputation boost.",
    "Which routes, airports, and aircraft the partner opens, and how many. The partner contract model that defines them is not built yet.",
    "Reliability requirement level and contract penalty size. The only number in code is a placeholder readiness target, not a contract term.",
    "Whether the offer expires. The docs do not say."
  ]
});
