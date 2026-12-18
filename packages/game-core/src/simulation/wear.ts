import type { SaveGame } from "@airline-career-sim/shared";

import type { ScheduledFlightOutcome } from "./types";

const CONDITION_WEAR_PER_BLOCK_HOUR = 0.1;

/**
 * Applies flight hours, cycles, and condition wear for operated outcomes.
 * Each operated flight adds one cycle, and condition falls by 0.1 points per flown block hour.
 *
 * @param save - Save state to update.
 * @param outcomes - Flight outcomes for the operating period.
 * @returns A new save with updated aircraft usage and condition.
 */
export const applyAircraftUsageOutcomes = (
  save: SaveGame,
  outcomes: readonly ScheduledFlightOutcome[]
): SaveGame => {
  const operatedOutcomes = outcomes.filter((outcome) => outcome.operated);
  if (operatedOutcomes.length === 0) return save;

  const usageByAircraft = new Map<string, { flightHours: number; cycles: number }>();
  for (const outcome of operatedOutcomes) {
    const current = usageByAircraft.get(outcome.aircraftInstanceId) ?? {
      flightHours: 0,
      cycles: 0
    };
    usageByAircraft.set(outcome.aircraftInstanceId, {
      flightHours: current.flightHours + outcome.blockTimeActuallyFlownMinutes / 60,
      cycles: current.cycles + 1
    });
  }

  return {
    ...save,
    aircraft: save.aircraft.map((aircraft) => {
      const usage = usageByAircraft.get(aircraft.id);
      if (!usage) return aircraft;
      return {
        ...aircraft,
        flightHours: aircraft.flightHours + usage.flightHours,
        cycles: aircraft.cycles + usage.cycles,
        condition: Math.max(
          0,
          Math.round(
            (aircraft.condition - usage.flightHours * CONDITION_WEAR_PER_BLOCK_HOUR) * 100
          ) / 100
        )
      };
    })
  };
};
