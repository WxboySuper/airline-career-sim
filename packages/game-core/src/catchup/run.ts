import type { SaveGame } from "@airline-career-sim/shared";

import type { DailyOperationsReport } from "../simulation/dailyReport";
import { runOperatingDay } from "../simulation/operatingDay";
import { createSeededRandomSource } from "../simulation/random";
import type { RandomSource } from "../simulation/types";
import { catchUpFailure, parseTimestampMs } from "./clock";
import { calculateCatchUpDuration } from "./duration";
import type { CatchUpClockInput } from "./eligibility";
import type { CatchUpResult } from "./types";

const MS_PER_GAME_DAY = 24 * 60 * 60 * 1000;

/**
 * Input for operations catch-up. Provide either a seed, which the function expands into one
 * continuous random stream, or a random source the caller controls.
 */
export type RunOperationsCatchUpInput = CatchUpClockInput &
  ({ seed: number; randomSource?: never } | { seed?: never; randomSource: RandomSource });

/** Describes the save and operations output of a successful catch-up. */
export type OperationsCatchUpValue = {
  save: SaveGame;
  daysSimulated: number;
  reports: DailyOperationsReport[];
  nextLastSimulatedAt: string;
};

/** Accumulates the save and reports while the catch-up days run in order. */
type CatchUpDaysValue = {
  save: SaveGame;
  reports: DailyOperationsReport[];
};

/**
 * Runs operations catch-up for a save: converts the real time since the last simulation update
 * into whole in-game days, then runs each day through the shared operating-day function. The
 * save passes from one day to the next, so day N sees the cash, wear, and condition left by day N-1.
 *
 * Catch-up runs operations only. It never accepts contracts, buys or leases aircraft, opens routes,
 * or completes objectives. It also runs no stop rules; those belong to a later catch-up step.
 *
 * Assumptions: the first catch-up day operates on the UTC calendar date of `currentGameTime`, and
 * each simulated day advances `currentGameTime` by 24 game hours. The save's `lastSimulatedAt`
 * moves to `nextLastSimulatedAt` from the duration calculation.
 *
 * @param input - The save, the current real wall-clock time, and the randomness to use.
 * @returns The updated save, the number of days run, one report per day, and the next anchor,
 *   or a failure when catch-up is blocked, the clock is bad, or less than one game day has passed.
 */
export const runOperationsCatchUp = (
  input: RunOperationsCatchUpInput
): CatchUpResult<OperationsCatchUpValue> => {
  const duration = calculateCatchUpDuration(input);
  if (!duration.ok) return duration;

  const daysToRun = duration.value.simulatedGameDays;
  if (daysToRun < 1) {
    return catchUpFailure(
      "not-eligible",
      "Less than one in-game day has passed since the last simulation update, so there is nothing to catch up."
    );
  }

  const startMs = parseTimestampMs("currentGameTime", input.save.currentGameTime);
  if (!startMs.ok) return startMs;

  const random = createCatchUpRandomSource(input);
  const days = runCatchUpDays(input.save, startMs.value, daysToRun, random);
  if (!days.ok) return days;

  const nextLastSimulatedAt = duration.value.nextLastSimulatedAt;
  return {
    ok: true,
    value: {
      save: finalizeCatchUpSave(days.value.save, startMs.value, daysToRun, nextLastSimulatedAt),
      daysSimulated: daysToRun,
      reports: days.value.reports,
      nextLastSimulatedAt
    }
  };
};

/**
 * Picks the random source for a catch-up run. A caller-supplied source is used as given. A seed
 * becomes one seeded stream, so every day of the run draws from the same continuous sequence.
 *
 * @param input - The catch-up input carrying either a seed or a random source.
 * @returns The random source that every simulated day in the run will use.
 */
const createCatchUpRandomSource = (input: RunOperationsCatchUpInput): RandomSource => {
  if (input.randomSource) return input.randomSource;
  return createSeededRandomSource(input.seed);
};

/**
 * Runs the given number of operating days in order, threading the save through each one.
 *
 * @param save - The save before the first catch-up day.
 * @param startMs - Epoch milliseconds of the save's current game time, the first operating day.
 * @param dayCount - Number of whole game days to run.
 * @param random - The random source shared by every day.
 * @returns The save after the last day and one report per day, or a failure if a date is invalid.
 */
const runCatchUpDays = (
  save: SaveGame,
  startMs: number,
  dayCount: number,
  random: RandomSource
): CatchUpResult<CatchUpDaysValue> => {
  let current = save;
  const reports: DailyOperationsReport[] = [];
  for (let dayIndex = 0; dayIndex < dayCount; dayIndex += 1) {
    const operatingDate = toUtcDateString(startMs + dayIndex * MS_PER_GAME_DAY);
    const outcome = runOperatingDay(current, operatingDate, random);
    if (!outcome.ok) return catchUpFailure("invalid-timestamp", outcome.message);
    current = outcome.save;
    reports.push(outcome.report);
  }
  return { ok: true, value: { save: current, reports } };
};

/**
 * Formats an epoch time as a UTC calendar date, the form the operating-day functions expect.
 *
 * @param ms - Epoch milliseconds.
 * @returns The UTC date as YYYY-MM-DD.
 */
const toUtcDateString = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/**
 * Advances the game clock and records the new real-time anchor on a save after catch-up finishes.
 * The game clock lives in both the save and its simulation config, so both are updated, as is the
 * airline's own last-simulated timestamp.
 *
 * @param save - The save after all catch-up days have run.
 * @param startMs - Epoch milliseconds of the game time before catch-up.
 * @param dayCount - Number of game days that were simulated.
 * @param nextLastSimulatedAt - The real-time anchor to store.
 * @returns The save with its game time and last-simulated timestamps updated.
 */
const finalizeCatchUpSave = (
  save: SaveGame,
  startMs: number,
  dayCount: number,
  nextLastSimulatedAt: string
): SaveGame => {
  const currentGameTime = new Date(startMs + dayCount * MS_PER_GAME_DAY).toISOString();
  return {
    ...save,
    currentGameTime,
    lastSimulatedAt: nextLastSimulatedAt,
    simulationConfig: { ...save.simulationConfig, currentGameTime },
    airline: { ...save.airline, lastSimulatedAt: nextLastSimulatedAt }
  };
};
