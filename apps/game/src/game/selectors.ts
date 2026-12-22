import {
  isObjectiveRewardClaimed,
  type ObjectiveRequirementType,
  type RegionalPartnerOfferPanelResult
} from "@airline-career-sim/game-core";
import type {
  CareerObjective,
  ObjectiveProgress,
  SaveGame,
  ScheduledFlight
} from "@airline-career-sim/shared";

/** Objective definition paired with its live progress and claim state. */
export interface ObjectiveView {
  objective: CareerObjective;
  progress: ObjectiveProgress;
  claimed: boolean;
  pendingClaim: boolean;
}

/** One requirement row ready for progress display. */
export interface RequirementProgressRow {
  id: string;
  type: ObjectiveRequirementType;
  description: string;
  current: number;
  target: number;
  met: boolean;
}

/** Next scheduled flight summary drawn from active schedules. */
export interface NextScheduledFlight {
  scheduleId: string;
  flightId: string;
  routeId: string;
  departureTimeLocal: string;
  originCode: string;
  destinationCode: string;
  daysOfOperation: readonly string[];
  status: ScheduledFlight["status"];
}

/** Real-time progress toward the next operating day. */
export interface DayProgress {
  elapsedMs: number;
  requiredMs: number;
  remainingMs: number;
  fraction: number;
}

/** Transaction totals derived only from recorded cash transactions. */
export interface FinanceSummary {
  income: number;
  expenses: number;
  net: number;
  transactionCount: number;
  categories: Array<{ category: string; total: number }>;
}

const DAY_NAMES: Record<string, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun"
};

/**
 * Returns the tracked objective's ID from the mirrored save fields.
 *
 * @param save - Save state to inspect.
 * @returns Objective ID when any mirror is present.
 */
export function getTrackedObjectiveId(save: SaveGame): string | undefined {
  return (
    save.objectiveState.trackedObjectiveId ??
    save.trackedObjectiveId ??
    save.airline.activeTrackedObjectiveId
  );
}

/**
 * Finds a completed objective whose reward has not been claimed yet. The highest-order
 * unclaimed completed objective wins so the main story track stays in front.
 *
 * @param save - Save state to inspect.
 * @returns Unclaimed completed objective view, or null when none awaits a claim.
 */
export function getPendingClaimObjective(save: SaveGame): ObjectiveView | null {
  const completed = save.objectiveProgress.filter(
    (progress) =>
      progress.status === "complete" && !isObjectiveRewardClaimed(save, progress.objectiveId)
  );
  if (completed.length === 0) return null;
  const ranked = completed
    .map((progress) => ({
      progress,
      objective: save.objectives.find((item) => item.id === progress.objectiveId)
    }))
    .filter((entry): entry is { objective: CareerObjective; progress: ObjectiveProgress } =>
      Boolean(entry.objective)
    )
    .sort((left, right) => (right.objective.order ?? 0) - (left.objective.order ?? 0));
  const winner = ranked[0];
  if (!winner) return null;
  return {
    objective: winner.objective,
    progress: winner.progress,
    claimed: false,
    pendingClaim: true
  };
}

/**
 * Selects the objective to show in the tracked objective panel. An active tracked objective wins;
 * otherwise an unclaimed completed objective is shown so its reward can be claimed; otherwise the
 * first active objective is used.
 *
 * @param save - Save state to inspect.
 * @returns Objective view for the panel, or null when no objective applies.
 */
export function getTrackedObjectiveView(save: SaveGame): ObjectiveView | null {
  const trackedId = getTrackedObjectiveId(save);
  const findView = (objectiveId: string | undefined): ObjectiveView | null => {
    if (!objectiveId) return null;
    const objective = save.objectives.find((item) => item.id === objectiveId);
    const progress = save.objectiveProgress.find((item) => item.objectiveId === objectiveId);
    if (!objective || !progress) return null;
    return {
      objective,
      progress,
      claimed: isObjectiveRewardClaimed(save, progress.objectiveId),
      pendingClaim:
        progress.status === "complete" && !isObjectiveRewardClaimed(save, progress.objectiveId)
    };
  };

  const tracked = findView(trackedId);
  if (tracked?.progress.status === "active") return tracked;
  const pending = getPendingClaimObjective(save);
  if (pending) return pending;
  if (tracked) return tracked;
  const firstActiveId = save.objectiveState.activeObjectiveIds[0];
  return findView(firstActiveId);
}

/**
 * Builds requirement progress rows for an objective from its progress record.
 *
 * @param objective - Objective definition.
 * @param progress - Recorded progress for the objective.
 * @returns One row per requirement, met when progress reaches its target.
 */
export function getRequirementProgressRows(
  objective: CareerObjective,
  progress: ObjectiveProgress
): RequirementProgressRow[] {
  return objective.requirements.map((requirement) => {
    const target = requirement.targetValue ?? 1;
    const current = progress.requirementProgress[requirement.id] ?? 0;
    return {
      id: requirement.id,
      type: requirement.type,
      description: requirement.description,
      current,
      target,
      met: current >= target
    };
  });
}

/**
 * Formats operating days as short human-readable names.
 *
 * @param days - Operating day codes.
 * @returns Comma-separated day abbreviations.
 */
export function formatOperatingDays(days: readonly string[]): string {
  return days.map((day) => DAY_NAMES[day] ?? day).join(", ");
}

/**
 * Finds the earliest active flight across active schedules, using the saved schedule and route
 * records without inventing timing or assignments.
 *
 * @param save - Save state to inspect.
 * @returns The next scheduled flight summary, or null when nothing is scheduled.
 */
export function getNextScheduledFlight(save: SaveGame): NextScheduledFlight | null {
  const candidates: NextScheduledFlight[] = [];
  for (const schedule of save.schedules) {
    if (schedule.status !== "active") continue;
    for (const flight of schedule.flights) {
      if (flight.status !== "active") continue;
      const origin = save.airports.find((airport) => airport.id === flight.originAirportId);
      const destination = save.airports.find(
        (airport) => airport.id === flight.destinationAirportId
      );
      candidates.push({
        scheduleId: schedule.id,
        flightId: flight.id,
        routeId: flight.routeId,
        departureTimeLocal: flight.departureTimeLocal,
        originCode: origin ? origin.iata || origin.icao : flight.originAirportId,
        destinationCode: destination
          ? destination.iata || destination.icao
          : flight.destinationAirportId,
        daysOfOperation: flight.daysOfOperation,
        status: flight.status
      });
    }
  }
  candidates.sort((left, right) => {
    if (left.departureTimeLocal !== right.departureTimeLocal) {
      return left.departureTimeLocal < right.departureTimeLocal ? -1 : 1;
    }
    return left.flightId < right.flightId ? -1 : left.flightId > right.flightId ? 1 : 0;
  });
  return candidates[0] ?? null;
}

/**
 * Measures how much real time has elapsed since the save's last simulation anchor and how much
 * remains before the next whole in-game operating day is due at the saved pace.
 *
 * @param save - Save state supplying lastSimulatedAt and simulationPace.
 * @param nowIso - Current real wall-clock timestamp.
 * @returns Progress details, or null when timestamps or pace are invalid.
 */
export function getUpcomingDayProgress(save: SaveGame, nowIso: string): DayProgress | null {
  const requiredMs = save.simulationPace.realMinutesPerGameDay * 60_000;
  const anchorMs = Date.parse(save.lastSimulatedAt);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(requiredMs) || requiredMs <= 0) return null;
  if (Number.isNaN(anchorMs) || Number.isNaN(nowMs)) return null;
  const elapsedMs = Math.max(0, nowMs - anchorMs);
  const remainder = elapsedMs % requiredMs;
  const remainingMs = remainder === 0 ? (elapsedMs === 0 ? requiredMs : 0) : requiredMs - remainder;
  return {
    elapsedMs,
    requiredMs,
    remainingMs,
    fraction: Math.min(1, remainder / requiredMs)
  };
}

/**
 * Decides whether the partner offer panel is relevant to the current save: readiness is met, the
 * offer is open or reviewed, or a decision has already been recorded. Old saves, locked saves
 * with unmet readiness, and failed offers stay hidden from the shell.
 *
 * @param result - Result of reading the partner offer panel from game-core.
 * @returns True when the shell may show the partner offer command and panel.
 */
export function isRegionalPartnerOfferRelevant(result: RegionalPartnerOfferPanelResult): boolean {
  if (!result.ok) return false;
  const { canOpenReview, status, decision } = result.value;
  return canOpenReview || status === "open" || status === "reviewed" || decision !== null;
}

/**
 * Builds finance totals and category sums from the save's recorded transactions only.
 *
 * @param save - Save state supplying finance transactions.
 * @returns Income, expenses, net, count, and category totals sorted by absolute size.
 */
export function getFinanceSummary(save: SaveGame): FinanceSummary {
  const transactions = save.financeState.transactionHistory;
  let income = 0;
  let expenses = 0;
  const categoryTotals = new Map<string, number>();
  for (const transaction of transactions) {
    if (transaction.amount >= 0) income += transaction.amount;
    else expenses += Math.abs(transaction.amount);
    categoryTotals.set(
      transaction.category,
      (categoryTotals.get(transaction.category) ?? 0) + transaction.amount
    );
  }
  const categories = [...categoryTotals.entries()]
    .map(([category, total]) => ({ category, total }))
    .sort((left, right) => {
      const difference = Math.abs(right.total) - Math.abs(left.total);
      return difference !== 0 ? difference : left.category.localeCompare(right.category);
    });
  return {
    income,
    expenses,
    net: income - expenses,
    transactionCount: transactions.length,
    categories
  };
}

/**
 * Returns recorded transactions newest first without mutating the save.
 *
 * @param save - Save state supplying finance transactions.
 * @returns Transactions in reverse recording order.
 */
export function getTransactionsNewestFirst(save: SaveGame) {
  return [...save.financeState.transactionHistory].reverse();
}

/**
 * Returns persisted operations reports newest first by creation time, then operating date.
 *
 * @param save - Save state supplying reports.
 * @returns Reports ordered newest first.
 */
export function getReportsNewestFirst(save: SaveGame) {
  return [...save.reports].sort((left, right) => {
    const createdDifference = right.createdAt.localeCompare(left.createdAt);
    if (createdDifference !== 0) return createdDifference;
    return right.simulatedTimeRange.startsAt.localeCompare(left.simulatedTimeRange.startsAt);
  });
}
