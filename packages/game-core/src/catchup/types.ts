/** Identifies why a catch-up request failed outright, so callers can show an actionable message. */
export type CatchUpErrorCode = "invalid-timestamp" | "clock-regressed" | "not-eligible";

/** Reasons a save is blocked from catch-up regardless of how much real time has passed. */
export type CatchUpBlockReason = "catch-up-disabled-by-pace" | "simulation-paused";

/** Reasons a save is not eligible for catch-up, including the blocking reasons and a too-short gap. */
export type CatchUpIneligibleReason = CatchUpBlockReason | "less-than-one-game-day-elapsed";

/** Describes a failed catch-up calculation with a human-readable message for the next implementer or UI. */
export type CatchUpError = {
  code: CatchUpErrorCode;
  message: string;
  reason?: CatchUpBlockReason;
};

/** Wraps either a successful catch-up value or an explicit, structured failure. */
export type CatchUpResult<TValue> =
  { ok: true; value: TValue } | { ok: false; error: CatchUpError };

/**
 * Describes the real-clock span from a save's last simulated moment to the current moment.
 * Both timestamps are real wall-clock values supplied by the caller; nothing here reads the system clock.
 */
export type RealTimeSpan = {
  fromMs: number;
  toMs: number;
  elapsedMs: number;
};
