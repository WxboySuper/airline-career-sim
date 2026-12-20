import type { SaveGame, SimulationPace } from "@airline-career-sim/shared";

import { getRealMsPerGameDay, measureRealTimeSpan } from "./clock";
import type { CatchUpBlockReason, CatchUpIneligibleReason, CatchUpResult } from "./types";

/** Input for catch-up functions: the save plus the real wall-clock time supplied by the caller. */
export type CatchUpClockInput = {
  save: SaveGame;
  now: string;
};

/** Describes whether a save may run catch-up now, with the real time that has elapsed. */
export type CatchUpEligibility =
  | {
      eligible: true;
      paceId: SimulationPace["id"];
      realElapsedMs: number;
    }
  | {
      eligible: false;
      reason: CatchUpIneligibleReason;
      paceId: SimulationPace["id"];
      realElapsedMs: number;
    };

/**
 * Returns the rule that blocks catch-up regardless of elapsed time, or undefined when none applies.
 * A pace with catch-up disabled (manual) always blocks; a paused save never accrues catch-up time.
 *
 * @param save - The save whose pace and pause state are checked.
 * @returns The blocking reason, or undefined when catch-up is not blocked by pace or pause.
 */
export const getCatchUpBlockReason = (save: SaveGame): CatchUpBlockReason | undefined => {
  if (!save.simulationPace.catchUpEnabled) return "catch-up-disabled-by-pace";
  if (save.simulationConfig.paused) return "simulation-paused";
  return undefined;
};

/**
 * Decides whether a save is eligible for operations catch-up at the supplied real time.
 * Eligibility requires catch-up to be enabled by the save's pace, the simulation not to be
 * paused, and at least one full in-game day of real time to have elapsed since the last update.
 * Invalid or regressing timestamps are returned as explicit failures rather than as ineligibility.
 *
 * @param input - The save and the current real wall-clock timestamp.
 * @returns An eligibility value with the reason when ineligible, or a failure for bad clock data.
 */
export const getCatchUpEligibility = (
  input: CatchUpClockInput
): CatchUpResult<CatchUpEligibility> => {
  const span = measureRealTimeSpan(input.save.lastSimulatedAt, input.now);
  if (!span.ok) return span;

  const paceId = input.save.simulationPace.id;
  const realElapsedMs = span.value.elapsedMs;
  const blockReason = getCatchUpBlockReason(input.save);
  if (blockReason !== undefined) {
    return { ok: true, value: { eligible: false, reason: blockReason, paceId, realElapsedMs } };
  }

  const realMsPerGameDay = getRealMsPerGameDay(input.save.simulationPace);
  if (realElapsedMs < realMsPerGameDay) {
    return {
      ok: true,
      value: {
        eligible: false,
        reason: "less-than-one-game-day-elapsed",
        paceId,
        realElapsedMs
      }
    };
  }
  return { ok: true, value: { eligible: true, paceId, realElapsedMs } };
};
