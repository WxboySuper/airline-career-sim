import { firstRegionalPartner, firstRegionalPartnerOffer } from "@airline-career-sim/game-data";
import {
  contractIdSchema,
  type ContractId,
  type ObjectiveProgress,
  type RegionalPartner,
  type RegionalPartnerOffer,
  type SaveGame
} from "@airline-career-sim/shared";

import {
  evaluateRegionalPartnerReadiness,
  REGIONAL_PARTNER_TRIGGER_OBJECTIVE_ID,
  type RegionalPartnerReadiness
} from "./regionalPartnerTrigger";

/**
 * Where the partner offer stands in a save.
 *
 * - `locked`: the trigger has not been made available. Readiness shows what remains.
 * - `open`: the trigger is available, so the player can review the offer.
 * - `reviewed`: the trigger objective is complete, and the offer may still be decided.
 */
export type RegionalPartnerOfferStatus = "locked" | "open" | "reviewed";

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

/** A recorded accept or decline story decision on the partner offer. */
export interface RegionalPartnerRecordedDecision {
  /** Which choice the player made. */
  decision: RegionalPartnerDecision;
  /** Story decision ID recorded in `storyState.majorDecisions`. */
  id: string;
  /** Player-facing label stored with the story decision. */
  label: string;
  /** Timestamp stored with the story decision, when present. */
  decidedAt?: string;
}

/** Whether the player can accept or decline the offer now, or why not. */
export interface RegionalPartnerAcceptanceState {
  /** True when the offer is open or reviewed, undecided, and has no partner contract yet. */
  available: boolean;
  /** Player-facing reason the offer cannot be decided, or null when it can be. */
  reason: string | null;
}

/** Everything the partner offer panel needs to render, derived from the save and game data. */
export interface RegionalPartnerOfferPanel {
  /** The partner airline making the offer. */
  partner: RegionalPartner;
  /** The offer terms: benefits, restrictions, and the design items that are not set yet. */
  offer: RegionalPartnerOffer;
  /** Where the offer stands in this save. */
  status: RegionalPartnerOfferStatus;
  /** Readiness gates with the reason each one is met or unmet. */
  readiness: RegionalPartnerReadiness;
  /**
   * True when the trigger is still locked and every readiness gate is met. The UI may then offer
   * an explicit review action that calls `makeRegionalPartnerTriggerAvailable`. This flag never
   * opens the review by itself.
   */
  canOpenReview: boolean;
  /** The accept or decline decision already recorded on the save, or null before one is made. */
  decision: RegionalPartnerRecordedDecision | null;
  /** Real acceptance state: whether the player may decide now, or why not. */
  acceptance: RegionalPartnerAcceptanceState;
}

/** Stable failure codes for building the partner offer panel. */
export type RegionalPartnerOfferError =
  "partner-offer-objective-missing" | "partner-offer-progress-missing" | "partner-offer-closed";

/** Successful result with the panel to render. */
export interface RegionalPartnerOfferPanelSuccess {
  /** Indicates that the panel can be rendered. */
  ok: true;
  /** The panel data. */
  value: RegionalPartnerOfferPanel;
}

/** Failed result with a stable code, a player-facing reason, and the readiness gates. */
export interface RegionalPartnerOfferPanelFailure {
  /** Indicates that the panel cannot be built for this save. */
  ok: false;
  /** Stable reason the panel could not be built. */
  error: RegionalPartnerOfferError;
  /** Player-facing or UI-facing explanation of what is missing or closed. */
  reason: string;
  /** Readiness gates. Still computed, so the UI can show them even when the offer is unavailable. */
  readiness: RegionalPartnerReadiness;
}

/** Result of asking for the partner offer panel. */
export type RegionalPartnerOfferPanelResult =
  RegionalPartnerOfferPanelSuccess | RegionalPartnerOfferPanelFailure;

/** Player-facing reason a save predates the Act 3 catalog. */
const OBJECTIVE_MISSING_REASON =
  "This save predates the Act 3 catalog, so the partner offer has no trigger to review. The catalog must be merged before the offer can appear.";

/** Player-facing reason the trigger objective exists without its progress record. */
const PROGRESS_MISSING_REASON =
  "The Act 3 partner trigger exists but has no progress record, so the offer cannot be reviewed until the save is repaired.";

/** Player-facing reason the trigger objective has failed. */
const OFFER_CLOSED_REASON =
  "The partner offer objective has failed, so this offer can no longer be reviewed.";

/** Player-facing reason the offer cannot be decided while the trigger is still locked. */
const OFFER_LOCKED_REASON = "The partner offer is locked until every readiness requirement is met.";

/** Player-facing reason the offer must be reviewed before it can be decided. */
const OFFER_REVIEW_FIRST_REASON = "Open the offer review before accepting or declining.";

/** Player-facing reason the accepted decision is final. */
const OFFER_ALREADY_ACCEPTED_REASON = `The ${firstRegionalPartner.shortName} partnership offer was already accepted. The decision is final.`;

/** Player-facing reason the declined decision is final. */
const OFFER_ALREADY_DECLINED_REASON = `The ${firstRegionalPartner.shortName} partnership offer was already declined. The decision is final.`;

/** Player-facing reason the partner contract blocks another decision. */
const PARTNER_CONTRACT_EXISTS_REASON = `The ${firstRegionalPartner.shortName} partnership contract is already on this save, so the offer cannot be decided again.`;

/** Maps each trigger progress status to an offer status. A failed trigger has no offer status. */
const OFFER_STATUS_BY_PROGRESS: Partial<
  Record<ObjectiveProgress["status"], RegionalPartnerOfferStatus>
> = {
  locked: "locked",
  available: "open",
  active: "open",
  complete: "reviewed"
};

/**
 * Builds the data for the Act 3 partner offer panel: the partner, the offer terms, where the offer
 * stands, the readiness gates, and any recorded decision. The function is pure. It never changes
 * the save, makes the trigger available, or records a decision.
 *
 * Saves that predate the Act 3 catalog still load. They return a failure with the readiness gates
 * and a reason, not an error that stops the game.
 *
 * @param save - Save state to read. It is not mutated.
 * @returns Structured success with the panel data, or a failure that explains why the offer is not
 * available.
 */
export const getRegionalPartnerOfferPanel = (save: SaveGame): RegionalPartnerOfferPanelResult => {
  const readiness = evaluateRegionalPartnerReadiness(save);
  const objectiveExists = save.objectives.some(
    (objective) => objective.id === REGIONAL_PARTNER_TRIGGER_OBJECTIVE_ID
  );
  if (!objectiveExists) {
    return failure("partner-offer-objective-missing", OBJECTIVE_MISSING_REASON, readiness);
  }
  const progress = findTriggerProgress(save);
  if (!progress) {
    return failure("partner-offer-progress-missing", PROGRESS_MISSING_REASON, readiness);
  }
  const status = OFFER_STATUS_BY_PROGRESS[progress.status];
  if (!status) {
    return failure("partner-offer-closed", OFFER_CLOSED_REASON, readiness);
  }
  const decision = findRegionalPartnerDecision(save);
  const contractExists = save.contracts.some(
    (contract) => contract.id === FIRST_REGIONAL_PARTNER_CONTRACT_ID
  );
  return {
    ok: true,
    value: buildPanel(status, readiness, decision, contractExists)
  };
};

/**
 * Finds the accept or decline decision the player already recorded for the partner offer. Accept
 * wins if a save somehow contains both, matching the decision refusal order.
 *
 * @param save - Save state to inspect.
 * @returns The recorded decision with its story record, or null when the player has not decided.
 */
export const findRegionalPartnerDecision = (
  save: SaveGame
): RegionalPartnerRecordedDecision | null =>
  findRecordedDecision(save, "accept", REGIONAL_PARTNER_ACCEPT_DECISION_ID) ??
  findRecordedDecision(save, "decline", REGIONAL_PARTNER_DECLINE_DECISION_ID);

/**
 * Looks up one offer decision in the story record.
 *
 * @param save - Save state to inspect.
 * @param decision - Decision represented by the story decision ID.
 * @param decisionId - Story decision ID to find.
 * @returns The recorded decision when present, or null.
 */
const findRecordedDecision = (
  save: SaveGame,
  decision: RegionalPartnerDecision,
  decisionId: string
): RegionalPartnerRecordedDecision | null => {
  const record = save.storyState.majorDecisions.find((item) => item.id === decisionId);
  if (!record) return null;
  return {
    decision,
    id: record.id,
    label: record.label,
    ...(record.decidedAt ? { decidedAt: record.decidedAt } : {})
  };
};

/**
 * Builds a failed panel result.
 *
 * @param error - Stable failure code.
 * @param reason - Player-facing explanation.
 * @param readiness - Readiness gates to include.
 * @returns The failure result.
 */
const failure = (
  error: RegionalPartnerOfferError,
  reason: string,
  readiness: RegionalPartnerReadiness
): RegionalPartnerOfferPanelFailure => ({ ok: false, error, reason, readiness });

/**
 * Assembles the panel data from the offer status, readiness gates, and recorded decision.
 *
 * @param status - Offer status read from the trigger progress.
 * @param readiness - Readiness gates for the save.
 * @param decision - Recorded accept or decline decision, or null.
 * @param contractExists - Whether the first partner contract is already on the save.
 * @returns The panel data.
 */
const buildPanel = (
  status: RegionalPartnerOfferStatus,
  readiness: RegionalPartnerReadiness,
  decision: RegionalPartnerRecordedDecision | null,
  contractExists: boolean
): RegionalPartnerOfferPanel => ({
  partner: firstRegionalPartner,
  offer: firstRegionalPartnerOffer,
  status,
  readiness,
  canOpenReview: status === "locked" && readiness.ready,
  decision,
  acceptance: buildAcceptance(status, readiness, decision, contractExists)
});

/**
 * Derives the real acceptance state from the status, readiness, decision, and partner contract.
 * The order matches the accept and decline refusal checks.
 *
 * @param status - Offer status read from the trigger progress.
 * @param readiness - Readiness gates for the save.
 * @param decision - Recorded accept or decline decision, or null.
 * @param contractExists - Whether the first partner contract is already on the save.
 * @returns Acceptance availability and the reason it is unavailable.
 */
const buildAcceptance = (
  status: RegionalPartnerOfferStatus,
  readiness: RegionalPartnerReadiness,
  decision: RegionalPartnerRecordedDecision | null,
  contractExists: boolean
): RegionalPartnerAcceptanceState => {
  if (status === "locked") {
    return {
      available: false,
      reason: readiness.ready ? OFFER_REVIEW_FIRST_REASON : OFFER_LOCKED_REASON
    };
  }
  if (decision) {
    return {
      available: false,
      reason:
        decision.decision === "accept"
          ? OFFER_ALREADY_ACCEPTED_REASON
          : OFFER_ALREADY_DECLINED_REASON
    };
  }
  if (contractExists) {
    return { available: false, reason: PARTNER_CONTRACT_EXISTS_REASON };
  }
  return { available: true, reason: null };
};

/**
 * Finds the progress record for the Act 3 partner trigger objective.
 *
 * @param save - Save state to inspect.
 * @returns The progress record when present.
 */
const findTriggerProgress = (save: SaveGame): ObjectiveProgress | undefined =>
  save.objectiveProgress.find(
    (progress) => progress.objectiveId === REGIONAL_PARTNER_TRIGGER_OBJECTIVE_ID
  );
