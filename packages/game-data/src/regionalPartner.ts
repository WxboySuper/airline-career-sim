import { regionalPartnerSchema, type RegionalPartner } from "@airline-career-sim/shared";

/** The fictional regional airline that makes the Act 3 partnership offer. */
export const firstRegionalPartner: RegionalPartner = regionalPartnerSchema.parse({
  id: "partner:prairie-crest",
  name: "Prairie Crest Regional",
  shortName: "Prairie Crest",
  callsign: "CRESTLINE",
  code: "PCR",
  homeAirportId: "airport:kmsn",
  headquarters: "Madison, Wisconsin",
  description:
    "A disciplined upper Midwest regional carrier connecting smaller communities to major gateways.",
  operatingProfile: {
    focus: "regional-feeder",
    credibility: "established",
    fleetScale: "regional",
    relationshipTradeoff:
      "Prairie Crest brings dependable traffic and credibility, while partner flying limits the affiliate's route freedom."
  }
});
