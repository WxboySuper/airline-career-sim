import type { SimulationPace } from "@airline-career-sim/shared";

import { catchUpFailure, getRealMsPerGameDay, measureRealTimeSpan } from "./clock";
import { getCatchUpBlockReason, type CatchUpClockInput } from "./eligibility";
import type { CatchUpBlockReason, CatchUpResult } from "./types";

/**
 * Describes how real elapsed time converts into whole in-game catch-up days for a save.
 * `nextLastSimulatedAt` is the real timestamp the save should store after catch-up finishes:
 * unconverted real time carries forward, except when the pace cap forfeits the excess.
 */
export type CatchUpDuration = {
  paceId: SimulationPace["id"];
  realElapsedMs: number;
  realMsPerGameDay: number;
  uncappedGameDays: number;
  simulatedGameDays: number;
  capGameDays: number | null;
  capped: boolean;
  consumedRealMs: number;
  forfeitedRealMs: number;
  nextLastSimulatedAt: string;
};

/**
 * Explains a pace or pause block in player-facing language for failure messages.
 *
 * @param reason - The block reason returned by getCatchUpBlockReason.
 * @param paceName - The save's pace display name, used in pace-based messages.
 * @returns A short sentence describing why catch-up cannot run.
 */
const describeBlockReason = (reason: CatchUpBlockReason, paceName: string): string =>
  reason === "catch-up-disabled-by-pace"
    ? `The ${paceName} pace does not run offline catch-up.`
    : "The simulation is paused, so no catch-up time accrues.";

/**
 * Converts the real time elapsed since a save's last simulated moment into whole in-game days.
 * The save's pace sets how many real minutes one game day takes, and its optional cap limits how
 * many game days one catch-up may run. Only whole days are simulated; the remaining real time is
 * carried forward in `nextLastSimulatedAt` so no fractional progress is lost. When the cap
 * applies, the excess real time is forfeited and `nextLastSimulatedAt` becomes `now`.
 *
 * @param input - The save (for pace and pause state) and the current real wall-clock timestamp.
 * @returns The converted duration, or a failure when catch-up is blocked or the clock data is bad.
 */
export const calculateCatchUpDuration = (
  input: CatchUpClockInput
): CatchUpResult<CatchUpDuration> => {
  const pace = input.save.simulationPace;
  const blockReason = getCatchUpBlockReason(input.save);
  if (blockReason !== undefined) {
    return catchUpFailure(
      "not-eligible",
      describeBlockReason(blockReason, pace.displayName),
      blockReason
    );
  }

  const span = measureRealTimeSpan(input.save.lastSimulatedAt, input.now);
  if (!span.ok) return span;

  const realMsPerGameDay = getRealMsPerGameDay(pace);
  const uncappedGameDays = Math.floor(span.value.elapsedMs / realMsPerGameDay);
  const capGameDays = pace.catchUpCapGameDays ?? null;
  const simulatedGameDays =
    capGameDays === null ? uncappedGameDays : Math.min(uncappedGameDays, capGameDays);
  const capped = simulatedGameDays < uncappedGameDays;
  const consumedRealMs = Math.floor(simulatedGameDays * realMsPerGameDay);
  const forfeitedRealMs = capped ? span.value.elapsedMs - consumedRealMs : 0;
  const nextMs = capped ? span.value.toMs : span.value.fromMs + consumedRealMs;

  return {
    ok: true,
    value: {
      paceId: pace.id,
      realElapsedMs: span.value.elapsedMs,
      realMsPerGameDay,
      uncappedGameDays,
      simulatedGameDays,
      capGameDays,
      capped,
      consumedRealMs,
      forfeitedRealMs,
      nextLastSimulatedAt: new Date(nextMs).toISOString()
    }
  };
};
