import type { AircraftType } from "@airline-career-sim/shared";

/** Default fixed departure and arrival taxi allowance for scheduled flights, in minutes. */
export const DEFAULT_SCHEDULE_TAXI_BUFFER_MINUTES = 12;

/** Default minimum ground turn time between scheduled flights, in minutes. */
export const DEFAULT_SCHEDULE_MINIMUM_TURN_TIME_MINUTES = 20;

/** Inputs for estimating scheduled flight block time. */
export type BlockTimeInput = {
  /** Route distance in nautical miles. Must be finite and greater than zero. */
  distanceNm: number;
  /** Aircraft cruise speed in knots true airspeed. Must be finite and greater than zero. */
  cruiseSpeedKtas: number;
  /**
   * Fixed taxi allowance in minutes. Defaults to the standard buffer.
   * Fractional minutes are truncated and negative values are clamped to zero.
   */
  taxiBufferMinutes?: number;
};

/** Stable error codes returned when block time inputs are invalid. */
export type BlockTimeErrorCode =
  | "block-time-distance-invalid"
  | "block-time-cruise-speed-invalid"
  | "block-time-taxi-buffer-invalid";

/** Structured error returned when block time inputs are invalid. */
export type BlockTimeError = {
  code: BlockTimeErrorCode;
  field: "distanceNm" | "cruiseSpeedKtas" | "taxiBufferMinutes";
  message: string;
};

/** Result of estimating scheduled flight block time in whole minutes. */
export type BlockTimeResult = { ok: true; value: number } | { ok: false; error: BlockTimeError };

/**
 * Estimates deterministic block time from route distance and aircraft cruise speed.
 *
 * Enroute time is rounded up to whole minutes before adding the taxi allowance. Fractional
 * taxi minutes are truncated and negative taxi values are clamped to zero, matching the
 * existing schedule timing behavior.
 *
 * @param input - Route distance, aircraft cruise speed, and optional taxi allowance.
 * @returns Whole-minute block time, or a structured error naming the invalid field.
 */
export const calculateBlockTimeMinutes = (input: BlockTimeInput): BlockTimeResult => {
  if (!Number.isFinite(input.distanceNm) || input.distanceNm <= 0) {
    return {
      ok: false,
      error: {
        code: "block-time-distance-invalid",
        field: "distanceNm",
        message: "Route distance must be a finite number greater than zero."
      }
    };
  }

  if (!Number.isFinite(input.cruiseSpeedKtas) || input.cruiseSpeedKtas <= 0) {
    return {
      ok: false,
      error: {
        code: "block-time-cruise-speed-invalid",
        field: "cruiseSpeedKtas",
        message: "Aircraft cruise speed must be a finite number greater than zero."
      }
    };
  }

  const taxiBufferMinutes = input.taxiBufferMinutes ?? DEFAULT_SCHEDULE_TAXI_BUFFER_MINUTES;
  if (!Number.isFinite(taxiBufferMinutes)) {
    return {
      ok: false,
      error: {
        code: "block-time-taxi-buffer-invalid",
        field: "taxiBufferMinutes",
        message: "Taxi buffer must be a finite number of minutes."
      }
    };
  }

  const enrouteMinutes = Math.ceil((input.distanceNm / input.cruiseSpeedKtas) * 60);
  const taxiMinutes = Math.max(0, Math.trunc(taxiBufferMinutes));
  return { ok: true, value: enrouteMinutes + taxiMinutes };
};

/** Aircraft fields needed to calculate the minimum scheduled turn time. */
export type TurnTimeAircraft = Pick<AircraftType, "turnTimeMinutes">;

/** Structured error returned when an aircraft turn time cannot be evaluated. */
export type MinimumTurnTimeError = {
  code: "minimum-turn-time-invalid";
  field: "turnTimeMinutes";
  message: string;
};

/** Result of calculating the minimum ground turn time between scheduled flights. */
export type MinimumTurnTimeResult =
  { ok: true; value: number } | { ok: false; error: MinimumTurnTimeError };

/**
 * Calculates the minimum turn time required between scheduled flights for an aircraft.
 *
 * Uses the larger of the global scheduled-flight minimum and the aircraft type's published
 * turn time. Negative or non-finite aircraft turn times are refused with a structured error.
 *
 * @param aircraftType - Aircraft type fields including its published turn time in minutes.
 * @returns Minimum turn time in minutes, or a structured error for invalid aircraft data.
 */
export const calculateMinimumTurnTimeMinutes = (
  aircraftType: TurnTimeAircraft
): MinimumTurnTimeResult => {
  if (!Number.isFinite(aircraftType.turnTimeMinutes) || aircraftType.turnTimeMinutes < 0) {
    return {
      ok: false,
      error: {
        code: "minimum-turn-time-invalid",
        field: "turnTimeMinutes",
        message: "Aircraft turn time must be a finite number of minutes that is zero or greater."
      }
    };
  }

  return {
    ok: true,
    value: Math.max(DEFAULT_SCHEDULE_MINIMUM_TURN_TIME_MINUTES, aircraftType.turnTimeMinutes)
  };
};
