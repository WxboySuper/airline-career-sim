import {
  ACT_THREE_ID,
  firstRegionalPartner,
  firstRegionalPartnerContractTerms
} from "@airline-career-sim/game-data";
import {
  contractIdSchema,
  contractSchema,
  type Contract,
  type ContractId,
  type SaveGame
} from "@airline-career-sim/shared";

import {
  getRegionalPartnerOfferPanel,
  type RegionalPartnerOfferError,
  type RegionalPartnerOfferStatus
} from "./regionalPartnerOffer";

/** Player decision on the Act 3 partner offer. */
export type RegionalPartnerDecision = "accept" | "decline";

/** Story decision ID recorded when the player accepts the partner offer. */
export const REGIONAL_PARTNER_ACCEPT_DECISION_ID = "decision:accept-prairie-crest-offer";

/** Story decision ID recorded when the player declines the partner offer. */
export const REGIONAL_PARTNER_DECLINE_DECISION_ID = "decision:decline-prairie-crest-offer";

/**
 * ID of the active partner contract created when the player accepts the offer. Routes name this
 * ID in `relatedContractIds` to pass `checkPartnerRouteEligibility`.
 */
export const FIRST_REGIONAL_PARTNER_CONTRACT_ID: ContractId = contractIdSchema.parse(
  "contract:prairie-crest-first-partner"
);

/**
 * Stable reasons the player cannot accept or decline the partner offer.
 *
 * - `catalog-missing`: the save predates the Act 3 catalog, so there is no trigger to decide on.
 * - `offer-progress-missing`: the trigger objective exists without a progress record.
 * - `offer-closed`: the trigger objective has failed.
 * - `offer-not-open`: the trigger is still locked. `status` carries its current offer status.
 * - `offer-already-decided`: the player already accepted or declined. `decision` is that choice.
 * - `partner-contract-exists`: the partner contract is already on the save without a recorded decision.
 */
export type RegionalPartnerDecisionError =
  | { code: "catalog-missing" }
  | { code: "offer-progress-missing" }
  | { code: "offer-closed" }
  | { code: "offer-not-open"; status: RegionalPartnerOfferStatus }
  | { code: "offer-already-decided"; decision: RegionalPartnerDecision }
  | { code: "partner-contract-exists"; contractId: ContractId };

/** Result of an accept or decline action. */
export type RegionalPartnerDecisionResult =
  { ok: true; value: SaveGame } | { ok: false; error: RegionalPartnerDecisionError };

/** Offer statuses from which the player may decide. A locked trigger is not open. */
const DECIDABLE_STATUSES: readonly RegionalPartnerOfferStatus[] = ["open", "reviewed"];

/**
 * Builds the active partner contract from the first partner terms template. Requirements come
 * from the template's reliability demand, with no target. Rewards, penalties, deadlines, route
 * links, and aircraft requirements stay unset because the design does not set them yet.
 *
 * @returns A validated contract with status `active`.
 */
export const buildFirstRegionalPartnerContract = (): Contract =>
  contractSchema.parse({
    id: FIRST_REGIONAL_PARTNER_CONTRACT_ID,
    type: "partner",
    title: `${firstRegionalPartner.shortName} partnership`,
    description:
      "The first partner contract with Prairie Crest Regional. Its restrictions apply while it is active. The reliability target, penalties, and route set are not set yet.",
    client: firstRegionalPartner.name,
    sender: firstRegionalPartner.name,
    actId: ACT_THREE_ID,
    relatedAirportIds: [],
    requirements: [
      {
        type: "maintain-reliability",
        description: `Keep airline reliability at the level ${firstRegionalPartner.shortName} requires. The level is not set yet.`
      }
    ],
    rewards: { unlockIds: [], nextObjectiveIds: [] },
    penalties: [],
    status: "active",
    partnerTerms: firstRegionalPartnerContractTerms
  });

/**
 * Accepts the Act 3 partner offer on the player's behalf. Records an accept story decision and
 * creates the active partner contract from the first partner terms.
 *
 * Pure: returns a new save and never mutates the input. Only the player calls this. Operations
 * catch-up, objective reward claims, and every other automatic path must never call it.
 *
 * Accepting does not open or link routes, assign aircraft, or change the trigger objective.
 *
 * @param save - Save state to update.
 * @returns The updated save on success, or a structured refusal.
 */
export const acceptRegionalPartnerOffer = (save: SaveGame): RegionalPartnerDecisionResult =>
  recordDecision(save, "accept");

/**
 * Declines the Act 3 partner offer on the player's behalf. Records a decline story decision and
 * creates no contract. The decision is final in this slice, so the offer cannot be accepted later.
 *
 * Pure: returns a new save and never mutates the input. Only the player calls this. Automatic
 * paths must never call it.
 *
 * @param save - Save state to update.
 * @returns The updated save on success, or a structured refusal.
 */
export const declineRegionalPartnerOffer = (save: SaveGame): RegionalPartnerDecisionResult =>
  recordDecision(save, "decline");

/**
 * Checks the offer and the save, then applies one decision.
 *
 * @param save - Save state to update.
 * @param decision - Accept or decline.
 * @returns The updated save, or the first refusal.
 */
const recordDecision = (
  save: SaveGame,
  decision: RegionalPartnerDecision
): RegionalPartnerDecisionResult => {
  const refusal = findRefusal(save);
  if (refusal) return { ok: false, error: refusal };
  const withDecision = addStoryDecision(save, decision);
  if (decision === "decline") return { ok: true, value: withDecision };
  return {
    ok: true,
    value: { ...withDecision, contracts: [...save.contracts, buildFirstRegionalPartnerContract()] }
  };
};

/**
 * Finds the first reason the player cannot decide on the offer.
 *
 * Order: catalog and progress, then open status, then an earlier decision, then a partner
 * contract already on the save.
 *
 * @param save - Save state to inspect.
 * @returns The refusal, or undefined when the player may decide.
 */
const findRefusal = (save: SaveGame): RegionalPartnerDecisionError | undefined => {
  const panel = getRegionalPartnerOfferPanel(save);
  if (!panel.ok) return panelRefusal(panel.error);
  const { status } = panel.value;
  if (!DECIDABLE_STATUSES.includes(status)) {
    return { code: "offer-not-open", status };
  }
  const decided = findEarlierDecision(save);
  if (decided) return { code: "offer-already-decided", decision: decided };
  if (save.contracts.some((contract) => contract.id === FIRST_REGIONAL_PARTNER_CONTRACT_ID)) {
    return { code: "partner-contract-exists", contractId: FIRST_REGIONAL_PARTNER_CONTRACT_ID };
  }
  return undefined;
};

/**
 * Maps a failed offer panel to a decision refusal.
 *
 * @param error - Panel failure code.
 * @returns The matching refusal.
 */
const panelRefusal = (error: RegionalPartnerOfferError): RegionalPartnerDecisionError => {
  if (error === "partner-offer-objective-missing") return { code: "catalog-missing" };
  if (error === "partner-offer-progress-missing") return { code: "offer-progress-missing" };
  return { code: "offer-closed" };
};

/**
 * Finds a decision the player already recorded for this offer.
 *
 * @param save - Save state to inspect.
 * @returns The recorded decision, or undefined when the player has not decided.
 */
const findEarlierDecision = (save: SaveGame): RegionalPartnerDecision | undefined => {
  const ids = new Set(save.storyState.majorDecisions.map((decision) => decision.id));
  if (ids.has(REGIONAL_PARTNER_ACCEPT_DECISION_ID)) return "accept";
  if (ids.has(REGIONAL_PARTNER_DECLINE_DECISION_ID)) return "decline";
  return undefined;
};

/**
 * Returns a save copy with the decision appended to the story record.
 *
 * @param save - Save state to update. It is not mutated.
 * @param decision - Accept or decline.
 * @returns A new save with one more major decision.
 */
const addStoryDecision = (save: SaveGame, decision: RegionalPartnerDecision): SaveGame => {
  const isAccept = decision === "accept";
  const id = isAccept ? REGIONAL_PARTNER_ACCEPT_DECISION_ID : REGIONAL_PARTNER_DECLINE_DECISION_ID;
  const label = isAccept
    ? `Accepted the ${firstRegionalPartner.name} partner offer`
    : `Declined the ${firstRegionalPartner.name} partner offer`;
  return {
    ...save,
    storyState: {
      ...save.storyState,
      majorDecisions: [
        ...save.storyState.majorDecisions,
        { id, label, decidedAt: save.currentGameTime }
      ]
    }
  };
};
