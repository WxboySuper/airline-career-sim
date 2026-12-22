# Progression

Progression is the system that connects the story, simulator, unlocks, and player freedom.

The player should always have meaningful direction, but should not feel trapped in a rigid tutorial path.

## Progression Types

### Career Objectives

Career objectives are the main story progression tasks.

They guide the player through the airline’s growth and unlock new systems, aircraft classes, airport types, contracts, and strategic decisions.

Examples:

- Operate your first route
- Complete your first scheduled day
- Maintain reliability above a target
- Carry a certain number of passengers
- Reach stable profitability
- Qualify for scheduled commuter operations
- Complete the first partner contract

Career objectives should be visible, understandable, and tied to the main storyline.

### Contracts

Contracts are optional side objectives.

They give the player extra money, reputation, unlocks, or opportunities. Some contracts are simple and recurring. Others are larger strategic opportunities.

Examples:

- Weekend event shuttle
- Small-town commuter subsidy
- Regional feeder route
- Medical travel support
- Corporate shuttle
- Seasonal tourism service
- Partner airline feeder contract

Contracts should give the player something useful to do outside the main story path.

### Milestones

Milestones are long-term achievements.

They reward growth but do not necessarily control story progression.

Examples:

- Carry 1,000 passengers
- Carry 10,000 passengers
- Operate 5 aircraft
- Operate 10 routes
- Maintain high reliability over 30 days
- Reach a cash reserve target

### Strategic Decisions

Strategic decisions are major story or business forks.

They should be rare, meaningful, and player-driven.

Examples:

- Accept a partner airline offer
- Deepen the partnership
- Explore independence
- Negotiate breakaway
- Hard break from partner
- Commit to a new hub strategy

## Unlock Philosophy

Unlocks should represent growing capability.

The player should unlock new opportunities because the airline has proven it can handle them.

Unlocks may be based on:

- Reliability
- Passenger volume
- Cash reserves
- Profitability
- Reputation
- Contract completion
- Aircraft experience
- Route count
- Airport class access
- Story act completion

## Rewards

Progression can reward the player with:

- Cash
- Reputation
- Operational trust
- New aircraft classes
- New airport classes
- New route types
- New contract types
- Partner offers
- Business upgrades
- Strategic decision availability
- Cosmetic options

Rewards should support growth without trivializing the business challenge.

## Player Pace

The player controls the pace.

A player may stay in an act longer to:

- Save money
- Complete contracts
- Improve reliability
- Build reputation
- Acquire aircraft
- Optimize schedules
- Prepare for the next story step

The game can suggest next steps, but should not force progression unless the player has chosen a scenario with strict rules.

## Time Model

The game uses a simulated clock.

The player can pause the game and resume operations. Simulation pace is selected at save creation.

Time movement should feel like a live operations simulator, not a turn-based day-clicker.

The player plans while paused, then runs the clock to operate flights.

The game should automatically pause or stop time for major blocking events, important story decisions, invalid schedules, serious financial warnings, grounded aircraft, or required player choices.

Operations catch-up is the offline version of the same time system. It simulates stable scheduled operations while the player is away, but it does not advance major story decisions automatically.

## Challenge Pressure

The game should create pressure through simulation systems, not arbitrary timers.

Pressure can come from:

- Operating costs
- Lease payments
- Aircraft condition
- Contract deadlines
- Reliability requirements
- Limited cash
- Airport limitations
- Partner restrictions
- Competitor behavior

## Progression Anti-Goals

Avoid:

- Giving the player large aircraft too early
- Unlocking systems before they matter
- Forcing story progression during catch-up
- Making contracts feel like random chores
- Making progression only about money
- Using fake mobile-game currencies as the main progression driver

## Feature Unlocks

Basic game features should unlock gradually through story objectives, especially during Act 1.

This allows the game to introduce complexity in layers.

Feature unlocks should feel like the airline gaining capability rather than the UI arbitrarily hiding tools.

Examples of early feature unlocks:

- Route planning
- Schedule board
- Operations report
- Operations catch-up
- Private contracts
- Business/finance view
- Maintenance view
- Certification path

### Unlock Rules (game-core)

- An objective's `rewards.unlockIds` are granted only when the player claims a completed objective's reward. Completion alone does not grant them.
- Granting is idempotent. Re-applying an unlock keeps its original `unlockedAt` stamp and leaves the save unchanged.
- Content gated by `relatedFeatureUnlockIds` or a required unlock is visible only when the airline holds every required unlock. Content with no requirements is always visible.
- A reward that names an unlock missing from the save's catalog is rejected without changing the save. The failure lists every unknown unlock ID.
- Missing unlocks can be listed for UI messages with `getMissingFeatureUnlocks`, so a hidden feature can say what it needs.
- Saves created before an unlock existed keep the unlocks they already hold. Granting a reward only adds to that set.

Not yet represented: airport and aircraft-category unlock state. These need schema work and belong to a follow-up issue.

### Act 2 Stubs (game-data)

`packages/game-data/src/actTwoContent.ts` holds the Scheduled Commuter stubs, drawn from the Act 2 mechanics in `docs/CareerStoryline.md`:

- Three objectives, `objective:operate-scheduled-routes` → `objective:prove-consistent-operations` → `objective:attract-partner-attention`. All are `visible: false`.
- Four unlocks: Scheduled Route Authority, Multiple Scheduled Routes, Small Fleet Growth, Recurring Contracts.

Current behavior:

- New saves carry these objectives as locked progress and list the unlocks in their feature catalog. Neither is held at creation.
- No Act 1 objective or reward links to an Act 2 entry, so Act 2 stays locked. The Act 1 to Act 2 transition is not wired. Its trigger is the Scheduled Commuter application, which is still a player choice.
- Saves created before this change do not contain the Act 2 catalog. Their Act 2 rewards are rejected with `unknown-unlock`, and the Act 1 flow is unchanged. Once the transition is wired, those saves need a catalog-merge migration.
- Requirement targets are unset on purpose. The Act 2 design pass sets them, along with rewards beyond the listed unlocks.

### Act 3 Partner Trigger (game-data, game-core)

`packages/game-data/src/actThreeContent.ts` holds one stub, `objective:review-partner-offer`, the gate for Prairie Crest Regional's partnership offer. Its readiness gate lives in `packages/game-core/src/progression/regionalPartnerTrigger.ts`:

- `evaluateRegionalPartnerReadiness(save)` is pure. It reports three gates, each with a reason: Attract Partner Attention is complete, the Recurring Contracts unlock is held, and airline reliability is at or above `REGIONAL_PARTNER_RELIABILITY_TARGET` (85).
- `makeRegionalPartnerTriggerAvailable(save)` is the only path that moves the trigger from `locked` to `available`. It fails with `partner-readiness-unmet` and the full readiness result until every gate passes. It never activates, completes, or rewards the objective, and it records no story decision or offer.

Current behavior:

- New saves carry the trigger as locked, hidden progress. It has no requirements and no rewards.
- No Act 1 or Act 2 objective lists the trigger as a successor, and no reward claim or operations catch-up reaches it. Only an explicit call to `makeRegionalPartnerTriggerAvailable` can start it. Nothing calls it yet.
- Saves created before this change do not contain the Act 3 catalog. The gate fails with `partner-trigger-objective-missing`, the readiness check still runs, and the save still validates.
- The 85 reliability target is an assumption that matches the Scheduled Commuter certification target. The Act 3 design pass sets the real value. No cash gate is defined yet, for the same reason.
- The offer itself (panel, contract, acceptance) belongs to PARTNER-02 and later. Acceptance remains a player decision.

### Act 3 Partner Offer Panel Data (game-data, game-core)

The offer's terms are data. The partner offer panel in `apps/game` renders this data and wires the explicit review, accept, and decline actions.

- `packages/game-data/src/regionalPartnerOffer.ts` holds `firstRegionalPartnerOffer`, validated by `regionalPartnerOfferSchema` in `packages/shared`. It lists six benefit kinds (funding, reputation, routes, aircraft access, airport access, passenger feed) and six restriction kinds (route freedom, reliability requirements, contract penalties, partner-controlled opportunities, aircraft control, aircraft at risk). Each kind appears once.
- `openDesign` lists every term the design docs do not set. The docs give no money amounts, reputation boost size, feed volume, route set, reliability level, penalty size, or offer expiry. The offer names no figure, and a test fails if any player-facing text contains a digit or currency symbol.
- `getRegionalPartnerOfferPanel(save)` is pure. It returns the partner, the offer, a status, the readiness gates, `canOpenReview`, the recorded `decision`, and the real `acceptance` state. It never changes the save.
  - `locked`: the trigger is locked. `canOpenReview` is true only when every readiness gate is met. It is a flag for the UI, and the UI must call `makeRegionalPartnerTriggerAvailable` as an explicit player action to open the review.
  - `open`: the trigger is `available` or `active`.
  - `reviewed`: the trigger objective is `complete`. The offer can still be decided.
  - Failure `partner-offer-objective-missing`: the save predates the Act 3 catalog. The failure still carries the readiness gates and a reason, and the save still loads.
  - Failure `partner-offer-progress-missing`: the trigger objective exists without a progress record.
  - Failure `partner-offer-closed`: the trigger objective has failed.
- `decision` is the accept or decline story record already in `storyState.majorDecisions`, or null when the player has not decided.
- `acceptance.available` is true only when the offer is `open` or `reviewed`, no decision is recorded, and the first partner contract is not already on the save. Otherwise it is false with a player-facing reason, matching the accept and decline refusal order.

### Act 3 Partner Contract Terms (game-data, game-core, shared)

A partner contract's terms are data. The model is in place, and no save contains a partner contract yet.

- Requirements stay on `Contract.requirements`. A partner's reliability demand is a `maintain-reliability` requirement, so the existing progress engine tracks it. No second copy is kept.
- `Contract.partnerTerms` is optional. It holds the restrictions and penalties that the requirement list cannot express. It names the partner and the offer it came from. Non-partner contracts and saves written before this change have no `partnerTerms`, and they still load.
- Restriction kinds: route freedom, aircraft control, aircraft at risk, and partner-controlled opportunities. Each restriction is wording only, with no figures.
- Penalties: the type and the size are optional. An unset field means "not set", never zero. The contract's own `penalties` list (charged on failure) is unchanged. Partner penalties are not charged by `failContract` yet.
- `firstRegionalPartnerContractTerms` in `packages/game-data/src/regionalPartnerContractTerms.ts` is the first template. It sets no penalty type or size, and it sets no reliability target.
- `checkPartnerContractTerms(contract)` fails when a `partner` contract has no terms, or when terms sit on a non-partner contract.
- `listPartnerTermGaps(contract)` lists the figures the design has not set: a reliability target, a penalty type, and a penalty size. The UI shows these. A missing reliability target never moves progress, because the engine does not invent a number.

### Act 3 Partner Route and Schedule Eligibility (game-core)

Pure checks that say whether a partner route can serve a partner contract, and whether an aircraft can fly it. They never accept a contract, open a route, or assign an aircraft.

- `checkPartnerRouteEligibility(save, contract, routeId)` refuses, in order: a non-`partner` contract (`contract-not-partner`), missing or misplaced partner terms (`partner-terms-invalid`), a contract that is not `active` (`partner-contract-not-active`), a missing route (`route-missing`), a route that is not `partner` kind (`route-not-partner-kind`), a route that does not name the contract in `relatedContractIds` (`route-not-linked-to-contract`), and a `closed` or `suspended` route (`route-not-operable`). Both airports then go through the Act 1 airport rules in `routes/eligibility.ts`.
- `checkPartnerScheduleEligibility(save, contract, { aircraftInstanceId, routeId })` runs the route check, then the aircraft rules: the aircraft exists and has a type, it is not restricted to other contracts (`ownership.restrictedToContractIds` and `contractRestrictions`), it is not grounded or in maintenance, its acquisition type is in `partnerAircraftRequirements.allowedOwnershipTypes`, and its effective reliability meets `minimumReliability` when that is set.
- `listUnsetAircraftTerms(contract)` lists figures the design has not set: no aircraft requirements at all, no minimum reliability, a minimum category the docs give no size order for (not checked), and `restrictedToPartnerFlying` (not checked yet). These are returned as `unsetTerms` and never refuse a schedule.
- Route authority (`canOpenRoute`) is not used. Act 1 grants no `partner` route kind, and this check does not open routes. A partner route is eligible only through an active partner contract that names it.
- Flight block checks (times, overlaps, range, runway) stay in `validateScheduledFlight`. Callers still run it for the flight itself.
- No route list, reliability target, or category order is set. The first partner contract template still has no `partnerAircraftRequirements`, so the aircraft rules are inactive until data sets them.

Not built yet: any UI that shows these results. The 85 reliability target is still a placeholder.

### Act 3 Partner Accept or Decline (game-core)

The player accepts or declines the partner offer through two pure actions in `packages/game-core/src/progression/regionalPartnerDecision.ts`. Nothing else calls them. Operations catch-up and objective reward claims cannot reach them, and a test checks that.

- `acceptRegionalPartnerOffer(save)` records `decision:accept-prairie-crest-offer` in `storyState.majorDecisions` and appends the active partner contract `contract:prairie-crest-first-partner`. The contract's terms come from `firstRegionalPartnerContractTerms`. Its one requirement is a `maintain-reliability` requirement with no target.
- `declineRegionalPartnerOffer(save)` records `decision:decline-prairie-crest-offer` and creates no contract.
- Both return a new save and never mutate the input. Both refuse with a structured `RegionalPartnerDecisionError`:
  - `catalog-missing`: the save predates the Act 3 catalog. The save still loads.
  - `offer-progress-missing` and `offer-closed`: the trigger record is missing or failed.
  - `offer-not-open` with `status: "locked"`: the trigger is not available yet. An `open` or `reviewed` offer may be decided.
  - `offer-already-decided` with the earlier `decision`: a decision is final, so a second accept or decline is refused.
  - `partner-contract-exists`: the partner contract is already on the save without a recorded decision.
- Accepting does not change the trigger objective, open or link routes, or assign aircraft. Routes stay unlinked until a route list is set, so `checkPartnerRouteEligibility` passes only for a partner route that names the contract in `relatedContractIds`.
- Left unset, because the design does not set them: reliability target, penalty type and size, cash and reputation rewards, deadline, route set, and partner aircraft requirements. The contract's `penalties` list stays empty.
- `getRegionalPartnerOfferPanel` reports the real acceptance state and recorded decision. The partner offer panel in `apps/game` opens the review with `makeRegionalPartnerTriggerAvailable` and calls these actions only after an explicit in-panel confirmation. Nothing calls them automatically.
