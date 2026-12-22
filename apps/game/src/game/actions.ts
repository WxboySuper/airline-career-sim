import {
  acceptRegionalPartnerOffer,
  activateSchedule,
  addRouteToSave,
  addScheduleToSave,
  buildCatchUpReport,
  claimObjectiveReward,
  completeObjective,
  createNewAirlineSave,
  createRoutePlan,
  createRoundTripSchedule,
  declineRegionalPartnerOffer,
  getCatchUpEligibility,
  isObjectiveRewardClaimed,
  makeRegionalPartnerTriggerAvailable,
  markDailyOperationsReportReviewed,
  markInboxMessageRead as markInboxMessageReadCore,
  pauseSimulation,
  recordDailyOperationsReport,
  recordObjectiveRequirementProgress,
  resumeSimulation,
  runOperationsCatchUp,
  updateObjectiveProgressFromDailyReport,
  type CatchUpReport,
  type CatchUpStopReason,
  type DailyOperationsReport,
  type GameplayResult,
  type RegionalPartnerDecision,
  type RegionalPartnerDecisionError,
  type RegionalPartnerTriggerError
} from "@airline-career-sim/game-core";
import {
  DEFAULT_AIRLINE_LIVERY,
  type AircraftTypeId,
  type AirlineLivery,
  type AirportId,
  type Difficulty,
  type InboxMessageId,
  type ObjectiveId,
  type RouteId,
  type SaveGame,
  type SimulationPace,
  type UserId
} from "@airline-career-sim/shared";

/** Input collected on the new career start screen. */
export interface NewCareerInput {
  airlineName: string;
  founderName: string;
  /** Radio call sign; blank falls back to one built from the airline name. */
  callsign?: string;
  starterAirportId: AirportId;
  starterAircraftTypeId: AircraftTypeId;
  simulationPaceId: SimulationPace["id"];
  difficulty: Difficulty;
  /** Optional livery; defaults to the standard cobalt north-star identity. */
  livery?: AirlineLivery;
}

/** Result of creating a fresh career save. */
export type CreateCareerResult = { ok: true; save: SaveGame } | { ok: false; message: string };

/** Result of a player-triggered game action. */
export type GameActionResult =
  | {
      ok: true;
      save: SaveGame;
      completedObjectiveIds: ObjectiveId[];
      message: string;
    }
  | { ok: false; message: string };

/** Result of advancing live operations to a real wall-clock time. */
export type LiveTickResult =
  | {
      ok: true;
      save: SaveGame;
      changed: boolean;
      daysSimulated: number;
      reports: DailyOperationsReport[];
      catchUpReport: CatchUpReport | null;
      stoppedEarly: boolean;
      stopReason: CatchUpStopReason | null;
      completedObjectiveIds: ObjectiveId[];
      messages: string[];
    }
  | { ok: false; message: string };

const PARTNER_TRIGGER_ERROR_MESSAGES: Record<RegionalPartnerTriggerError, string> = {
  "partner-trigger-objective-missing":
    "This save predates the Act 3 partner catalog, so the offer cannot be reviewed.",
  "partner-trigger-progress-missing":
    "The partner offer trigger has no progress record, so the review cannot open until the save is repaired.",
  "partner-trigger-not-locked": "The partner offer review is not waiting to be opened.",
  "partner-readiness-unmet":
    "Meet every partner readiness requirement before opening the offer review."
};

/**
 * Formats a structured partner decision refusal for display.
 *
 * @param error - Structured refusal from game-core.
 * @returns Player-facing error sentence.
 */
function partnerDecisionErrorMessage(error: RegionalPartnerDecisionError): string {
  if (error.code === "offer-already-decided") {
    return error.decision === "accept"
      ? "The partner offer was already accepted. The decision is final."
      : "The partner offer was already declined. The decision is final.";
  }
  switch (error.code) {
    case "catalog-missing":
      return "This save predates the Act 3 partner catalog, so the offer cannot be decided.";
    case "offer-progress-missing":
      return "The partner offer trigger has no progress record, so the offer cannot be decided until the save is repaired.";
    case "offer-closed":
      return "The partner offer has closed and can no longer be decided.";
    case "offer-not-open":
      return "Open the offer review before accepting or declining.";
    case "partner-contract-exists":
      return "The partnership contract is already on this save, so the offer cannot be decided again.";
  }
}

const CLAIM_ERROR_MESSAGES: Record<string, string> = {
  "objective-not-found": "Objective was not found in this save.",
  "objective-progress-missing": "Objective progress is missing from this save.",
  "objective-not-complete": "Objective requirements are not complete yet.",
  "unknown-unlock": "Objective reward references an unlock the save does not know.",
  "objective-not-in-act-one": "Objective belongs to another act and cannot be claimed here.",
  "objective-not-trackable": "The next objective cannot be tracked."
};

/**
 * Derives a 2-3 character airline code from the airline name.
 *
 * @param airlineName - Player-entered airline name.
 * @returns Uppercase letters or digits suitable for the save's airline code.
 */
export function deriveAirlineCode(airlineName: string): string {
  const words = airlineName.trim().split(/\s+/).filter(Boolean);
  const initials = words
    .map((word) => word.replace(/[^a-z0-9]/gi, "").charAt(0))
    .join("")
    .toUpperCase();
  const compact = airlineName.replace(/[^a-z0-9]/gi, "").toUpperCase();
  const candidate = initials.length >= 2 ? initials : compact;
  return (candidate || "AIR").padEnd(2, "X").slice(0, 3);
}

/**
 * Validates a new career input and creates a real paused game-core save.
 *
 * @param input - Start screen selections.
 * @param nowIso - Current wall-clock timestamp for founding and game time.
 * @returns The created save or a player-facing error message.
 */
export function createCareerSave(input: NewCareerInput, nowIso: string): CreateCareerResult {
  const airlineName = input.airlineName.trim();
  const founderName = input.founderName.trim();
  if (airlineName.length === 0) {
    return { ok: false, message: "Airline name is required." };
  }
  if (founderName.length === 0) {
    return { ok: false, message: "Founder name is required." };
  }
  try {
    const save = createNewAirlineSave({
      userId: "user:local-founder" as UserId,
      airlineName,
      founderName,
      ...(input.callsign?.trim() ? { airlineCallsign: input.callsign.trim().toUpperCase() } : {}),
      airlineCode: deriveAirlineCode(airlineName),
      starterAirportId: input.starterAirportId,
      starterAircraftTypeId: input.starterAircraftTypeId,
      simulationPaceId: input.simulationPaceId,
      difficulty: input.difficulty,
      livery: input.livery ?? DEFAULT_AIRLINE_LIVERY,
      createdAt: nowIso,
      currentGameTime: nowIso,
      paused: true
    });
    return { ok: true, save };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Could not create the new career."
    };
  }
}

/**
 * Marks every active objective whose requirements are met as complete. It never claims rewards
 * or activates successors.
 *
 * @param save - Save state to update. It is not mutated.
 * @returns The updated save and IDs of objectives completed by this pass.
 */
export function completeReadyObjectives(save: SaveGame): {
  save: SaveGame;
  completedObjectiveIds: ObjectiveId[];
} {
  let current = save;
  const completedObjectiveIds: ObjectiveId[] = [];
  for (const objectiveId of new Set(save.objectiveState.activeObjectiveIds)) {
    const progress = current.objectiveProgress.find(
      (candidate) => candidate.objectiveId === objectiveId
    );
    if (progress?.status !== "active") continue;
    const completion = completeObjective(current, objectiveId);
    if (completion.ok) {
      current = completion.value;
      completedObjectiveIds.push(objectiveId);
    }
  }
  return { save: current, completedObjectiveIds };
}

/**
 * Synchronizes goal progress that is already provable from save state, such as having opened a
 * route or built a round-trip schedule. Safe to call repeatedly because progress is capped.
 *
 * @param save - Save state to inspect.
 * @returns Save with any matching requirement progress recorded.
 */
export function syncObjectiveProgressFromState(save: SaveGame): SaveGame {
  let current = save;
  if (save.routes.length > 0) {
    const recorded = recordObjectiveRequirementProgress(current, "choose-route");
    if (recorded.ok) current = recorded.value;
  }
  const hasRoundTrip = save.schedules.some((schedule) => schedule.flights.length >= 2);
  if (hasRoundTrip) {
    const recorded = recordObjectiveRequirementProgress(current, "build-schedule");
    if (recorded.ok) current = recorded.value;
  }
  const hasCompletedContract = save.contracts.some((contract) => contract.status === "complete");
  if (hasCompletedContract) {
    const recorded = recordObjectiveRequirementProgress(current, "complete-contract");
    if (recorded.ok) current = recorded.value;
  }
  return current;
}

/**
 * Finalizes a save after a player action: records provable state progress, completes ready
 * objectives, and pauses simulation whenever an objective completes.
 *
 * @param save - Save after the action's primary state change.
 * @param message - Player-facing success message when no objective also completes.
 * @returns Successful action result with completion details.
 */
function finalizeAction(save: SaveGame, message: string): GameActionResult {
  const synced = syncObjectiveProgressFromState(save);
  const completed = completeReadyObjectives(synced);
  const paused =
    completed.completedObjectiveIds.length > 0 ? pauseSimulation(completed.save) : completed.save;
  return {
    ok: true,
    save: paused,
    completedObjectiveIds: completed.completedObjectiveIds,
    message
  };
}

/**
 * Formats gameplay validation errors into one player-facing sentence.
 *
 * @param result - Failed gameplay result.
 * @returns Joined validation messages.
 */
function gameplayErrorMessage<T>(result: Extract<GameplayResult<T>, { ok: false }>): string {
  return result.errors.map((error) => error.message).join(" ");
}

/**
 * Opens the first scheduled route from the airline's home base using game-core validation.
 *
 * @param save - Current save state.
 * @param destinationAirportId - Destination airport picked on the map.
 * @returns Updated save or a validation message.
 */
export function openFirstRoute(save: SaveGame, destinationAirportId: AirportId): GameActionResult {
  if (save.routes.length > 0) {
    return { ok: false, message: "The first scheduled route is already open." };
  }
  const aircraft = save.aircraft[0];
  if (!aircraft) {
    return { ok: false, message: "No aircraft is available to open a route." };
  }
  const plan = createRoutePlan(save, {
    originAirportId: save.airline.homeAirportId,
    destinationAirportId,
    aircraftInstanceId: aircraft.id
  });
  if (!plan.ok) return { ok: false, message: gameplayErrorMessage(plan) };
  const added = addRouteToSave(save, plan.value);
  if (!added.ok) return { ok: false, message: gameplayErrorMessage(added) };
  return finalizeAction(added.value, `Opened route ${plan.value.id}.`);
}

/**
 * Builds and activates a daily round trip on an existing route with the starter aircraft.
 *
 * @param save - Current save state.
 * @param routeId - Route to schedule.
 * @param departureTimeLocal - First local departure in HH:MM.
 * @param turnTimeMinutes - Ground turn time in minutes.
 * @returns Updated save or a validation message.
 */
export function buildFirstSchedule(
  save: SaveGame,
  routeId: RouteId,
  departureTimeLocal: string,
  turnTimeMinutes: number
): GameActionResult {
  const aircraft = save.aircraft[0];
  if (!aircraft) {
    return { ok: false, message: "No aircraft is available to schedule." };
  }
  const roundTrip = createRoundTripSchedule(save, {
    aircraftInstanceId: aircraft.id,
    routeId,
    firstDepartureTimeLocal: departureTimeLocal,
    turnTimeMinutes
  });
  if (!roundTrip.ok) return { ok: false, message: gameplayErrorMessage(roundTrip) };
  const withSchedule = addScheduleToSave(save, roundTrip.value);
  if (!withSchedule.ok) return { ok: false, message: gameplayErrorMessage(withSchedule) };
  const activated = activateSchedule(withSchedule.value, roundTrip.value.id);
  if (!activated.ok) return { ok: false, message: gameplayErrorMessage(activated) };
  return finalizeAction(activated.value, `Activated daily round trip ${roundTrip.value.id}.`);
}

/**
 * Marks a persisted operations report as reviewed by the player.
 *
 * @param save - Current save state.
 * @param reportId - Persisted report identifier selected in the Reports workspace.
 * @returns Updated save or an error message.
 */
export function reviewOperationsReport(save: SaveGame, reportId: string): GameActionResult {
  const report = save.reports.find((candidate) => candidate.id === reportId);
  if (!report) return { ok: false, message: "The selected operations report was not found." };
  const date = report.simulatedTimeRange.startsAt.slice(0, 10);
  const dailyReport: DailyOperationsReport = {
    date,
    flights: [],
    totals: {
      revenue: report.revenue,
      operatingCost: 0,
      maintenanceCost: report.costs,
      net: report.profitLoss
    },
    passengersCarried: report.passengersCarried,
    aircraftConditionChanges: report.aircraftConditionChanges.map((change) => ({
      aircraftInstanceId: change.aircraftId,
      conditionBefore: change.conditionBefore,
      conditionAfter: change.conditionAfter,
      change: change.conditionAfter - change.conditionBefore
    })),
    notableEvents: report.warnings
  };
  const reviewed = markDailyOperationsReportReviewed(save, dailyReport);
  if (!reviewed.ok) {
    return { ok: false, message: "The operations report could not be marked reviewed." };
  }
  return finalizeAction(reviewed.value, `Reviewed operations report for ${date}.`);
}

/**
 * Records progress for reviewing the Finance workspace.
 *
 * @param save - Current save state.
 * @returns Updated save or error message.
 */
export function reviewFinance(save: SaveGame): GameActionResult {
  const recorded = recordObjectiveRequirementProgress(save, "review-finance");
  if (!recorded.ok) {
    return { ok: false, message: "Finance review progress could not be recorded." };
  }
  return finalizeAction(recorded.value, "Reviewed the finance ledger.");
}

/**
 * Records progress for inspecting aircraft condition and maintenance.
 *
 * @param save - Current save state.
 * @returns Updated save or error message.
 */
export function reviewMaintenance(save: SaveGame): GameActionResult {
  const recorded = recordObjectiveRequirementProgress(save, "review-maintenance");
  if (!recorded.ok) {
    return { ok: false, message: "Maintenance review progress could not be recorded." };
  }
  return finalizeAction(recorded.value, "Inspected aircraft condition.");
}

/**
 * Claims a completed objective's reward using game-core reward rules.
 *
 * @param save - Current save state.
 * @param objectiveId - Completed objective to claim.
 * @returns Updated save or a player-facing failure message.
 */
export function claimObjective(save: SaveGame, objectiveId: ObjectiveId): GameActionResult {
  const claimed = claimObjectiveReward(save, objectiveId);
  if (!claimed.ok) {
    return {
      ok: false,
      message: CLAIM_ERROR_MESSAGES[claimed.error] ?? "The objective reward could not be claimed."
    };
  }
  const objective = save.objectives.find((item) => item.id === objectiveId);
  return finalizeAction(claimed.value, `Reward claimed for ${objective?.title ?? objectiveId}.`);
}

/**
 * Explicitly opens the Act 3 partner offer review by making the trigger objective available.
 * Only the player calls this through the partner offer panel; nothing opens the review on its own.
 *
 * @param save - Current save state.
 * @returns Updated save or a player-facing refusal message.
 */
export function openRegionalPartnerReview(save: SaveGame): GameActionResult {
  const opened = makeRegionalPartnerTriggerAvailable(save);
  if (!opened.ok) {
    return { ok: false, message: PARTNER_TRIGGER_ERROR_MESSAGES[opened.error] };
  }
  return finalizeAction(opened.value.save, "Opened the Prairie Crest partnership offer review.");
}

/**
 * Records the player's final accept or decline decision on the Act 3 partner offer through
 * game-core. Accepting creates the active partner contract; declining creates none.
 *
 * @param save - Current save state.
 * @param decision - Player's explicit accept or decline choice.
 * @returns Updated save or a player-facing refusal message.
 */
export function decideRegionalPartnerOffer(
  save: SaveGame,
  decision: RegionalPartnerDecision
): GameActionResult {
  const result =
    decision === "accept" ? acceptRegionalPartnerOffer(save) : declineRegionalPartnerOffer(save);
  if (!result.ok) {
    return { ok: false, message: partnerDecisionErrorMessage(result.error) };
  }
  return finalizeAction(
    result.value,
    decision === "accept"
      ? "Accepted the Prairie Crest partnership offer. The first partner contract is active."
      : "Declined the Prairie Crest partnership offer."
  );
}

/**
 * Marks one saved inbox message read for the player.
 *
 * @param save - Current save state.
 * @param messageId - Inbox message selected by the player.
 * @returns Updated save or a player-facing error message.
 */
export function markInboxMessageRead(save: SaveGame, messageId: InboxMessageId): GameActionResult {
  const message = save.inboxMessages.find((candidate) => candidate.id === messageId);
  if (!message) {
    return { ok: false, message: "The selected inbox message was not found." };
  }
  const marked = markInboxMessageReadCore(save, messageId);
  return finalizeAction(marked, `Read inbox message: ${message.subject}.`);
}

/**
 * Pauses the save without changing simulation anchors.
 *
 * @param save - Current save state.
 * @returns Updated paused save.
 */
export function pauseGame(save: SaveGame): SaveGame {
  return pauseSimulation(save);
}

/**
 * Resumes a paused save unless a completed objective is still waiting for its reward claim.
 *
 * @param save - Current save state.
 * @param nowIso - Current wall-clock timestamp.
 * @returns Successful resumed save or a blocking message.
 */
export function resumeGame(
  save: SaveGame,
  nowIso: string
): { ok: true; save: SaveGame } | { ok: false; message: string } {
  const unclaimed = save.objectiveProgress.some(
    (progress) =>
      progress.status === "complete" && !isObjectiveRewardClaimed(save, progress.objectiveId)
  );
  if (unclaimed) {
    return {
      ok: false,
      message: "Claim the completed objective reward before resuming the clock."
    };
  }
  const resumed = resumeSimulation(save, nowIso);
  if (!resumed.ok) return { ok: false, message: resumed.error.message };
  return { ok: true, save: resumed.value };
}

/**
 * Advances live operations to the supplied wall-clock time through the shared catch-up engine.
 * Whole elapsed in-game days run through game-core, persist daily reports, advance objective
 * progress, and pause for objective completions or blocking safety stops.
 *
 * @param save - Current save state.
 * @param nowIso - Current real wall-clock timestamp.
 * @param seed - Deterministic random seed for the run.
 * @returns Tick outcome with updated save, reports, completions, and event messages.
 */
export function advanceOperationsTick(
  save: SaveGame,
  nowIso: string,
  seed: number
): LiveTickResult {
  const eligibility = getCatchUpEligibility({ save, now: nowIso });
  if (!eligibility.ok) return { ok: false, message: eligibility.error.message };
  if (!eligibility.value.eligible) {
    const reason = eligibility.value.reason;
    if (reason === "less-than-one-game-day-elapsed" || reason === "simulation-paused") {
      return {
        ok: true,
        save,
        changed: false,
        daysSimulated: 0,
        reports: [],
        catchUpReport: null,
        stoppedEarly: false,
        stopReason: null,
        completedObjectiveIds: [],
        messages: []
      };
    }
    return {
      ok: false,
      message: `The ${save.simulationPace.displayName} pace does not run automatic operations.`
    };
  }

  const result = runOperationsCatchUp({ save, now: nowIso, seed });
  if (!result.ok) return { ok: false, message: result.error.message };

  let current = result.value.save;
  const messages: string[] = [];
  for (const report of result.value.reports) {
    current = recordDailyOperationsReport(current, report);
    const progress = updateObjectiveProgressFromDailyReport(current, report);
    if (!progress.ok) {
      return {
        ok: false,
        message: `Objective progress could not be updated (${progress.error}).`
      };
    }
    current = progress.value;
  }

  if (result.value.daysSimulated > 0) {
    const recorded = recordObjectiveRequirementProgress(current, "use-catch-up");
    if (recorded.ok) current = recorded.value;
    messages.push(
      `${result.value.daysSimulated} operating ${result.value.daysSimulated === 1 ? "day" : "days"} simulated.`
    );
  }

  const completed = completeReadyObjectives(current);
  current = completed.save;
  if (completed.completedObjectiveIds.length > 0) {
    current = pauseSimulation(current);
    for (const objectiveId of completed.completedObjectiveIds) {
      const title = current.objectives.find((objective) => objective.id === objectiveId)?.title;
      messages.push(`Objective complete: ${title ?? objectiveId}. Simulation paused.`);
    }
  }

  const catchUpReport =
    result.value.daysSimulated > 0
      ? buildCatchUpReport({ saveBefore: save, result: result.value })
      : null;
  if (result.value.stoppedEarly) {
    if (catchUpReport?.stop) {
      if (result.value.stopReason !== "catch-up-cap-reached") {
        current = pauseSimulation(current);
      }
      messages.push(catchUpReport.stop.message);
    }
  }

  return {
    ok: true,
    save: current,
    changed: current !== save,
    daysSimulated: result.value.daysSimulated,
    reports: result.value.reports,
    catchUpReport,
    stoppedEarly: result.value.stoppedEarly,
    stopReason: result.value.stopReason,
    completedObjectiveIds: completed.completedObjectiveIds,
    messages
  };
}
