import type { SaveGame } from "@airline-career-sim/shared";

import { buildDailyOperationsReportWithIndex, type DailyOperationsReport } from "./dailyReport";
import { simulateScheduledFlightOutcomesForDayWithIndex } from "./flightOutcomes";
import { buildOperatingDayLookupIndex } from "./lookupIndex";
import { applyFlightFinancialOutcomesWithIndex } from "./revenue";
import type { RandomSource } from "./types";
import { applyAircraftUsageOutcomes } from "./wear";

/** Describes the result of simulating one operating day: the updated save and its daily report. */
export type OperatingDayResult =
  { ok: true; save: SaveGame; report: DailyOperationsReport } | { ok: false; message: string };

/**
 * Runs one operating day through the shared simulation steps, in the order every caller uses:
 * flight outcomes, then passenger revenue and operating costs, then aircraft wear, then the daily
 * report. Manual advancement and operations catch-up both call this function, so the rules for a
 * day live in one place.
 *
 * The function does not change schedules, routes, aircraft ownership, contracts, or objectives.
 * It only records flight finances, flight hours, cycles, and condition.
 *
 * @param save - The save to simulate. It is not mutated; a new save is returned.
 * @param operatingDate - The UTC calendar day to simulate, formatted as YYYY-MM-DD.
 * @param randomSource - Deterministic random values in [0, 1) for the day's flight outcomes.
 * @returns The updated save and the day's report, or a failure when the operating date is invalid.
 */
export const runOperatingDay = (
  save: SaveGame,
  operatingDate: string,
  randomSource: RandomSource
): OperatingDayResult => {
  const lookup = buildOperatingDayLookupIndex(save);
  const simulation = simulateScheduledFlightOutcomesForDayWithIndex(
    {
      save,
      operatingDate,
      randomSource
    },
    lookup
  );
  if (simulation.dateError) return { ok: false, message: simulation.dateError };

  const financialResult = applyFlightFinancialOutcomesWithIndex(save, simulation.outcomes, lookup);
  const wearResult = applyAircraftUsageOutcomes(financialResult, simulation.outcomes);
  const report = buildDailyOperationsReportWithIndex(
    {
      date: operatingDate,
      flightOutcomes: simulation.outcomes,
      saveBefore: save,
      financialResult,
      wearResult
    },
    lookup.aircraftById
  );

  return { ok: true, save: wearResult, report };
};
