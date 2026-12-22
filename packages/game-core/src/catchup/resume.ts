import type { SaveGame } from "@airline-career-sim/shared";

import { parseTimestampMs } from "./clock";
import type { CatchUpResult } from "./types";

/**
 * Resumes a paused save and rebases its last-simulated anchor to the resume time. Without the
 * rebase, the real time spent paused would count as catch-up the next time the save is opened.
 *
 * A save that is already running is returned unchanged. Rebasing it would forfeit the real time
 * since its last update, which the simulation should still convert into game days.
 *
 * @param save - The save to resume. It is not mutated.
 * @param now - The real wall-clock timestamp of the resume, as an ISO 8601 string.
 * @returns The resumed save with `lastSimulatedAt` set to `now` on both the save and the airline,
 *   or a failure when `now` is not a valid timestamp.
 */
export const resumeSimulation = (save: SaveGame, now: string): CatchUpResult<SaveGame> => {
  const nowMs = parseTimestampMs("now", now);
  if (!nowMs.ok) return nowMs;
  if (!save.simulationConfig.paused) return { ok: true, value: save };

  const rebasedAt = new Date(nowMs.value).toISOString();
  return {
    ok: true,
    value: {
      ...save,
      lastSimulatedAt: rebasedAt,
      simulationConfig: { ...save.simulationConfig, paused: false },
      airline: { ...save.airline, lastSimulatedAt: rebasedAt }
    }
  };
};

/**
 * Pauses a running save without changing its timestamps. Paused time does not accrue operations
 * progress, and resuming later rebases the anchor so paused time never becomes catch-up time.
 * An already paused save is returned unchanged.
 *
 * @param save - The save to pause. It is not mutated.
 * @returns The paused save with `simulationConfig.paused` set to true.
 */
export const pauseSimulation = (save: SaveGame): SaveGame => {
  if (save.simulationConfig.paused) return save;
  return {
    ...save,
    simulationConfig: { ...save.simulationConfig, paused: true }
  };
};
