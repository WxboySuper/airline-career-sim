import { firstRegionalPartner, firstRegionalPartnerOffer } from "@airline-career-sim/game-data";
import type {
  ObjectiveProgress,
  RegionalPartner,
  RegionalPartnerOffer,
  SaveGame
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
 * - `reviewed`: the trigger objective is complete. No decision is recorded by this slice.
 */
export type RegionalPartnerOfferStatus = "locked" | "open" | "reviewed";

/** Player-facing reason that acceptance is unavailable. Kept as text so the UI can show it as is. */
export const REGIONAL_PARTNER_ACCEPTANCE_UNAVAILABLE_REASON =
  "Accepting the offer is not built yet. Reviewing the offer records no decision.";

/** Whether the player can accept the offer. Acceptance is not built, so it is never available. */
export interface RegionalPartnerAcceptanceState {
  /** Always false until acceptance is built as a player decision. */
  available: false;
  /** Player-facing reason acceptance is unavailable. */
  reason: string;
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
  /** Acceptance state. Always unavailable in this slice. */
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
 * stands, and the readiness gates. The function is pure. It never changes the save, makes the
 * trigger available, or records a decision. Acceptance is never available in this slice.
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
  return {
    ok: true,
    value: buildPanel(status, readiness)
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
 * Assembles the panel data from the offer status and readiness gates.
 *
 * @param status - Offer status read from the trigger progress.
 * @param readiness - Readiness gates for the save.
 * @returns The panel data.
 */
const buildPanel = (
  status: RegionalPartnerOfferStatus,
  readiness: RegionalPartnerReadiness
): RegionalPartnerOfferPanel => ({
  partner: firstRegionalPartner,
  offer: firstRegionalPartnerOffer,
  status,
  readiness,
  canOpenReview: status === "locked" && readiness.ready,
  acceptance: { available: false, reason: REGIONAL_PARTNER_ACCEPTANCE_UNAVAILABLE_REASON }
});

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
