/**
 * Act 2 (Scheduled Commuter) objective and unlock stubs.
 *
 * These entries exist so the save catalog can hold Act 2 records before the Act 1 to Act 2
 * transition is wired. They come from the Act 2 mechanics in `docs/CareerStoryline.md`. They are
 * not a finished objective chain: targets and rewards beyond the listed unlocks are left for the
 * Act 2 design pass. Nothing in Act 1 lists these objectives as next steps, so they stay locked
 * until that transition ships.
 */

/** Identifier of the Scheduled Commuter act. */
export const ACT_TWO_ID = "act2";

/** Objective that opens the Act 2 chain once the transition is wired. */
export const ACT_TWO_ENTRY_OBJECTIVE_ID = "objective:operate-scheduled-routes";

/** Final Act 2 objective, whose completion shows the airline is worth a partner's attention. */
export const ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID = "objective:attract-partner-attention";

/** Act 2 feature unlock stubs, granted only by Act 2 objective rewards. */
export const actTwoFeatureUnlocks = [
  {
    id: "unlock:scheduled-route-authority",
    name: "Scheduled Route Authority",
    description: "Permits repeatable scheduled service between small commuter airports.",
    actId: ACT_TWO_ID,
    category: "operations",
    unlockOrder: 14,
    sourceObjectiveId: "objective:operate-scheduled-routes"
  },
  {
    id: "unlock:multiple-scheduled-routes",
    name: "Multiple Scheduled Routes",
    description: "Lets the airline run more than one scheduled route.",
    actId: ACT_TWO_ID,
    category: "operations",
    unlockOrder: 15,
    sourceObjectiveId: "objective:prove-consistent-operations"
  },
  {
    id: "unlock:small-fleet-growth",
    name: "Small Fleet Growth",
    description: "Lets the airline plan growth beyond a single aircraft.",
    actId: ACT_TWO_ID,
    category: "operations",
    unlockOrder: 16,
    sourceObjectiveId: "objective:prove-consistent-operations"
  },
  {
    id: "unlock:recurring-contracts",
    name: "Recurring Contracts",
    description: "Opens early recurring contract work for a dependable commuter airline.",
    actId: ACT_TWO_ID,
    category: "contracts",
    unlockOrder: 17,
    sourceObjectiveId: "objective:attract-partner-attention"
  }
] as const;

/**
 * Act 2 objective stubs. Requirement targets are omitted on purpose: the runtime treats a missing
 * target as one, and the Act 2 design pass will set real values.
 */
export const actTwoObjectives = [
  {
    id: "objective:operate-scheduled-routes",
    title: "Operate Scheduled Routes",
    description: "Run repeatable scheduled service between commuter airports.",
    actId: ACT_TWO_ID,
    order: 1,
    objectiveType: "main-story",
    phase: "scheduled-commuter",
    requirements: [
      {
        id: "operate-scheduled-route-service",
        type: "operate-routes",
        description: "Operate scheduled service on at least one route."
      }
    ],
    rewards: {
      unlockIds: ["unlock:scheduled-route-authority"],
      nextObjectiveIds: ["objective:prove-consistent-operations"]
    },
    relatedFeatureUnlockIds: ["unlock:scheduled-route-authority"],
    relatedInboxMessageIds: [],
    trackable: true,
    completionSummary: "The airline holds scheduled route authority.",
    nextObjectiveId: "objective:prove-consistent-operations",
    milestoneIds: [],
    visible: false
  },
  {
    id: "objective:prove-consistent-operations",
    title: "Prove Consistent Operations",
    description: "Keep scheduled service running consistently across several days.",
    actId: ACT_TWO_ID,
    order: 2,
    objectiveType: "main-story",
    phase: "scheduled-commuter",
    requirements: [
      {
        id: "maintain-consistent-scheduled-service",
        type: "maintain-reliability",
        description: "Keep scheduled service consistent across several operating days."
      }
    ],
    rewards: {
      unlockIds: ["unlock:multiple-scheduled-routes", "unlock:small-fleet-growth"],
      nextObjectiveIds: ["objective:attract-partner-attention"]
    },
    relatedFeatureUnlockIds: ["unlock:multiple-scheduled-routes", "unlock:small-fleet-growth"],
    relatedInboxMessageIds: [],
    trackable: true,
    completionSummary: "Reliability is starting to create credibility.",
    nextObjectiveId: "objective:attract-partner-attention",
    milestoneIds: [],
    visible: false
  },
  {
    id: ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID,
    title: "Attract Partner Attention",
    description: "Complete recurring service work that shows the airline is dependable.",
    actId: ACT_TWO_ID,
    order: 3,
    objectiveType: "main-story",
    phase: "scheduled-commuter",
    requirements: [
      {
        id: "complete-recurring-service-contract",
        type: "complete-contract",
        description: "Complete a recurring service contract."
      }
    ],
    rewards: {
      unlockIds: ["unlock:recurring-contracts"],
      nextObjectiveIds: []
    },
    relatedFeatureUnlockIds: ["unlock:recurring-contracts"],
    relatedInboxMessageIds: [],
    trackable: true,
    completionSummary: "A larger partner airline has noticed the commuter operation.",
    milestoneIds: [],
    visible: false
  }
] as const;
