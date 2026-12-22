/**
 * Act 3 (Regional Partner) trigger objective stub.
 *
 * The single objective here marks the point where Prairie Crest Regional may make its partnership
 * offer. It comes from the Act 3 mechanics in `docs/CareerStoryline.md` and the trigger rules in
 * `docs/Progression.md`. It is a gate, not an offer: the objective has no requirements of its own
 * and grants no rewards. Whether the offer is made, reviewed, or accepted belongs to the offer
 * flow (PARTNER-02 and later), and the player makes that choice.
 *
 * The objective is `visible: false` and no Act 2 or Act 1 objective lists it as a successor, so
 * nothing in story progression, reward claims, or operations catch-up can make it available. The
 * readiness gate in `packages/game-core` is the only path to `available`, and it must be called
 * explicitly.
 */

/** Identifier of the Regional Partner act. */
export const ACT_THREE_ID = "act3";

/** Objective that marks the partner offer window once the readiness gates pass. */
export const ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID = "objective:review-partner-offer";

/**
 * Act 3 objective stubs. The trigger objective has an empty requirement list on purpose: its
 * readiness is checked by the game-core gate, not by progress counters. The Act 3 design pass
 * decides whether it should later track requirements of its own.
 */
export const actThreeObjectives = [
  {
    id: ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID,
    title: "Review the Regional Partner Offer",
    description:
      "Prairie Crest Regional has seen enough dependable commuter service to consider a partnership. The offer is yours to review.",
    actId: ACT_THREE_ID,
    order: 1,
    objectiveType: "main-story",
    phase: "regional-partner",
    requirements: [],
    rewards: {
      unlockIds: [],
      nextObjectiveIds: []
    },
    relatedFeatureUnlockIds: [],
    relatedInboxMessageIds: [],
    trackable: true,
    completionSummary: "The partnership offer has been reviewed.",
    milestoneIds: [],
    visible: false
  }
] as const;
