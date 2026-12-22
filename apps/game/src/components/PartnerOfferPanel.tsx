import { useState } from "react";

import {
  getRegionalPartnerOfferPanel,
  type RegionalPartnerDecision,
  type RegionalPartnerOfferPanel as PartnerOfferPanelData,
  type RegionalPartnerReadiness,
  type RegionalPartnerRecordedDecision
} from "@airline-career-sim/game-core";
import type { SaveGame } from "@airline-career-sim/shared";

import { formatDateTime } from "../game/format";
import type { GameStore } from "../game/store";

/** Props for the Act 3 partner offer workspace panel. */
export interface PartnerOfferPanelProps {
  save: SaveGame;
  store: GameStore;
}

type PartnerOfferDisplayState = "locked" | "ready" | "open" | "accepted" | "declined";

const DISPLAY_STATE_LABELS: Record<PartnerOfferDisplayState, string> = {
  locked: "Locked",
  ready: "Ready to review",
  open: "Offer open",
  accepted: "Accepted",
  declined: "Declined"
};

const DISPLAY_STATE_TAG_CLASSES: Record<PartnerOfferDisplayState, string> = {
  locked: "tag tag--locked",
  ready: "tag tag--accent",
  open: "tag tag--accent",
  accepted: "tag tag--ok",
  declined: "tag tag--locked"
};

interface OfferTermRow {
  label: string;
  detail: string;
}

/**
 * Resolves the panel's visible state from the offer status, review flag, and recorded decision.
 *
 * @param panel - Partner offer panel data from game-core.
 * @returns Display state used for the status tag and action area.
 */
function resolveDisplayState(panel: PartnerOfferPanelData): PartnerOfferDisplayState {
  if (panel.decision) return panel.decision.decision === "accept" ? "accepted" : "declined";
  if (panel.status === "locked") return panel.canOpenReview ? "ready" : "locked";
  return "open";
}

/**
 * Renders the readiness gates with met or unmet tags and their reasons.
 *
 * @param props - Readiness evaluation from game-core.
 * @returns Readiness section.
 */
function ReadinessSection({ readiness }: { readiness: RegionalPartnerReadiness }) {
  return (
    <section className="partner-offer__section" aria-label="Offer readiness">
      <h3>Readiness</h3>
      <p className="empty-copy">
        {readiness.ready
          ? "Every readiness requirement is met."
          : "Meet every readiness requirement before opening the offer review."}
      </p>
      <ul className="partner-offer__list partner-offer__gates">
        {readiness.checks.map((check) => (
          <li key={check.id}>
            <div className="partner-offer__gate-header">
              <strong>{check.requirement}</strong>
              <span className={`tag ${check.met ? "tag--ok" : "tag--locked"}`}>
                {check.met ? "Met" : "Unmet"}
              </span>
            </div>
            <p>{check.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface OfferTermListProps {
  title: string;
  ariaLabel: string;
  items: readonly OfferTermRow[];
}

/**
 * Renders one offer term list such as benefits or restrictions.
 *
 * @param props - Section title, accessible label, and rows to list.
 * @returns Term list section.
 */
function OfferTermList({ title, ariaLabel, items }: OfferTermListProps) {
  return (
    <section className="partner-offer__section" aria-label={ariaLabel}>
      <h3>{title}</h3>
      <ul className="partner-offer__list">
        {items.map((item) => (
          <li key={item.label}>
            <strong>{item.label}</strong>
            <p>{item.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Renders every offer term the design does not set yet, each marked "Not set".
 *
 * @param props - Unset design items from the offer data.
 * @returns Unset terms section.
 */
function UnsetTermsSection({ items }: { items: readonly string[] }) {
  return (
    <section className="partner-offer__section" aria-label="Unset offer terms">
      <h3>Terms not set yet</h3>
      <p className="empty-copy">
        The design does not set these figures or terms. They stay not set until the terms are
        defined.
      </p>
      <ul className="partner-offer__list partner-offer__unsets">
        {items.map((item, index) => (
          <li key={`open-design-${index}`}>
            <p>{item}</p>
            <span className="tag tag--locked">Not set</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Shows the final accept or decline decision recorded on the save.
 *
 * @param props - Recorded story decision from game-core.
 * @returns Recorded decision summary.
 */
function RecordedDecision({ decision }: { decision: RegionalPartnerRecordedDecision }) {
  const accepted = decision.decision === "accept";
  return (
    <section className="partner-offer__decision" role="status" aria-label="Recorded decision">
      <div className="partner-offer__decision-header">
        <span className={`tag ${accepted ? "tag--ok" : "tag--locked"}`}>
          {accepted ? "Accepted" : "Declined"}
        </span>
        {decision.decidedAt ? (
          <span className="partner-offer__timestamp">{formatDateTime(decision.decidedAt)}</span>
        ) : null}
      </div>
      <strong>{decision.label}</strong>
      <p>
        {accepted
          ? "The decision is final. The first Prairie Crest partner contract is active; the offer cannot be accepted or declined again."
          : "The decision is final. No partner contract was created and the offer cannot be accepted later."}
      </p>
    </section>
  );
}

/**
 * Act 3 partner offer workspace panel. Shows the partner, offer terms, readiness gates, and unset
 * figures, and lets the player open the review, accept, or decline with an explicit in-panel
 * confirmation. The panel never opens the review or records a decision on its own.
 *
 * @param props - Current save and store API.
 * @returns Partner offer panel.
 */
export function PartnerOfferPanel({ save, store }: PartnerOfferPanelProps) {
  const [pendingDecision, setPendingDecision] = useState<RegionalPartnerDecision | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const result = getRegionalPartnerOfferPanel(save);

  const runAction = async (action: () => Promise<boolean>, fallback: string): Promise<boolean> => {
    setSubmitting(true);
    setActionError(null);
    try {
      const ok = await action();
      if (!ok) setActionError(store.getState().error ?? fallback);
      return ok;
    } catch (error) {
      setActionError(error instanceof Error ? `${fallback} ${error.message}` : fallback);
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const openReview = (): void => {
    void runAction(
      () => store.openRegionalPartnerReview(),
      "The partner offer review could not be opened."
    );
  };

  const confirmDecision = (): void => {
    const decision = pendingDecision;
    if (!decision) return;
    void (async () => {
      const ok = await runAction(
        () => store.decideRegionalPartnerOffer(decision),
        decision === "accept"
          ? "The partner offer could not be accepted."
          : "The partner offer could not be declined."
      );
      if (ok) setPendingDecision(null);
    })();
  };

  if (!result.ok) {
    return (
      <section className="workspace-panel partner-offer" aria-label="Partner offer">
        <div className="workspace-panel__header">
          <div>
            <p className="eyebrow">Act 3 · Regional partner</p>
            <h2>Partner Offer</h2>
          </div>
          <span className="tag tag--locked">Unavailable</span>
        </div>
        <div className="partner-offer__body">
          <p className="drawer-note">{result.reason}</p>
          <ReadinessSection readiness={result.readiness} />
        </div>
      </section>
    );
  }

  const panel = result.value;
  const offer = panel.offer;
  const decision = panel.decision;
  const displayState = resolveDisplayState(panel);
  const canOpenReview = panel.status === "locked" && panel.canOpenReview;
  const canDecide = decision === null && panel.acceptance.available;

  return (
    <section className="workspace-panel partner-offer" aria-label="Partner offer">
      <div className="workspace-panel__header">
        <div>
          <p className="eyebrow">Act 3 · Regional partner</p>
          <h2>{offer.title}</h2>
        </div>
        <span className={DISPLAY_STATE_TAG_CLASSES[displayState]}>
          {DISPLAY_STATE_LABELS[displayState]}
        </span>
      </div>

      {actionError ? (
        <div className="report-error" role="alert">
          <div>
            <strong>Partner offer action failed</strong>
            <p>{actionError}</p>
          </div>
          <button className="ghost-button" type="button" onClick={() => setActionError(null)}>
            Dismiss
          </button>
        </div>
      ) : null}

      <div className="partner-offer__summary">
        <p className="partner-offer__partner">
          <strong>{panel.partner.name}</strong> · {panel.partner.headquarters}
        </p>
        <p className="partner-offer__text">{offer.summary}</p>
        <p className="drawer-note">{panel.partner.description}</p>
      </div>

      {decision ? <RecordedDecision decision={decision} /> : null}

      {!decision && canOpenReview ? (
        <div className="partner-offer__actions">
          <button
            className="primary-button primary-button--compact"
            type="button"
            disabled={submitting}
            onClick={openReview}
          >
            {submitting ? "Opening review…" : "Open offer review"}
          </button>
          <p className="drawer-note">
            Opening the review shows the accept and decline choices. It does not accept the offer.
          </p>
        </div>
      ) : null}

      {!decision && panel.status !== "locked" ? (
        canDecide ? (
          <div className="partner-offer__actions">
            {pendingDecision ? (
              <div
                className="partner-offer__confirm"
                role="group"
                aria-label="Confirm partner offer decision"
              >
                <strong>
                  {pendingDecision === "accept"
                    ? "Confirm accepting the offer"
                    : "Confirm declining the offer"}
                </strong>
                <p>
                  {pendingDecision === "accept"
                    ? "Accepting records the decision, starts the first Prairie Crest partner contract, and is final. This cannot be undone."
                    : "Declining records the decision, creates no partner contract, and is final. The offer cannot be accepted later."}
                </p>
                <div className="partner-offer__action-row">
                  <button
                    className="primary-button primary-button--compact"
                    type="button"
                    disabled={submitting}
                    onClick={confirmDecision}
                  >
                    {submitting
                      ? "Saving…"
                      : pendingDecision === "accept"
                        ? "Confirm accept"
                        : "Confirm decline"}
                  </button>
                  <button
                    className="ghost-button"
                    type="button"
                    disabled={submitting}
                    onClick={() => setPendingDecision(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="partner-offer__action-row">
                  <button
                    className="primary-button primary-button--compact"
                    type="button"
                    disabled={submitting}
                    onClick={() => setPendingDecision("accept")}
                  >
                    Accept offer
                  </button>
                  <button
                    className="secondary-button"
                    type="button"
                    disabled={submitting}
                    onClick={() => setPendingDecision("decline")}
                  >
                    Decline offer
                  </button>
                </div>
                <p className="drawer-note">
                  Accept and decline are final. Each choice asks for confirmation before it is
                  recorded.
                </p>
              </>
            )}
          </div>
        ) : (
          <p className="drawer-note partner-offer__unavailable">{panel.acceptance.reason}</p>
        )
      ) : null}

      {!decision && panel.status === "locked" && !panel.canOpenReview ? (
        <p className="drawer-note partner-offer__unavailable">{panel.acceptance.reason}</p>
      ) : null}

      <div className="partner-offer__layout">
        <div className="partner-offer__column">
          <OfferTermList title="Benefits" ariaLabel="Offer benefits" items={offer.benefits} />
          <OfferTermList
            title="Restrictions"
            ariaLabel="Offer restrictions"
            items={offer.restrictions}
          />
        </div>
        <div className="partner-offer__column">
          <ReadinessSection readiness={panel.readiness} />
          <UnsetTermsSection items={offer.openDesign} />
        </div>
      </div>
    </section>
  );
}
