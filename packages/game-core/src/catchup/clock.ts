import type { SimulationPace } from "@airline-career-sim/shared";

import type { CatchUpBlockReason, CatchUpErrorCode, CatchUpResult, RealTimeSpan } from "./types";

const MS_PER_MINUTE = 60_000;

/**
 * Builds a failed catch-up result.
 *
 * @param code - Machine-readable failure code.
 * @param message - Actionable explanation of the failure.
 * @param reason - Optional block reason, set when the failure comes from pace or pause rules.
 * @returns A failed CatchUpResult with no value.
 */
export const catchUpFailure = <TValue = never>(
  code: CatchUpErrorCode,
  message: string,
  reason?: CatchUpBlockReason
): CatchUpResult<TValue> => ({
  ok: false,
  error: reason === undefined ? { code, message } : { code, message, reason }
});

/**
 * Parses one ISO timestamp into epoch milliseconds, naming the field in any error.
 *
 * @param label - Field name used in the error message, such as "now".
 * @param value - ISO 8601 timestamp to parse.
 * @returns The epoch milliseconds, or an invalid-timestamp failure.
 */
export const parseTimestampMs = (label: string, value: string): CatchUpResult<number> => {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) {
    return catchUpFailure(
      "invalid-timestamp",
      `${label} must be an ISO 8601 timestamp, received "${value}".`
    );
  }
  return { ok: true, value: ms };
};

/**
 * Measures the real time between a save's last simulated moment and the current moment.
 * A current time earlier than the last simulated time is rejected so a bad device clock
 * cannot silently produce negative or inflated catch-up.
 *
 * @param lastSimulatedAt - Real wall-clock timestamp of the last simulation update.
 * @param now - Real wall-clock timestamp supplied by the caller.
 * @returns The span in milliseconds, or a failure for invalid or regressing timestamps.
 */
export const measureRealTimeSpan = (
  lastSimulatedAt: string,
  now: string
): CatchUpResult<RealTimeSpan> => {
  const from = parseTimestampMs("lastSimulatedAt", lastSimulatedAt);
  if (!from.ok) return from;
  const to = parseTimestampMs("now", now);
  if (!to.ok) return to;

  const elapsedMs = to.value - from.value;
  if (elapsedMs < 0) {
    return catchUpFailure(
      "clock-regressed",
      `now (${now}) is earlier than lastSimulatedAt (${lastSimulatedAt}). Check the device clock or the save data.`
    );
  }
  return { ok: true, value: { fromMs: from.value, toMs: to.value, elapsedMs } };
};

/**
 * Returns how many real milliseconds one in-game day takes at a simulation pace.
 *
 * @param pace - The save's selected simulation pace.
 * @returns Real milliseconds per in-game day.
 */
export const getRealMsPerGameDay = (pace: SimulationPace): number =>
  pace.realMinutesPerGameDay * MS_PER_MINUTE;
