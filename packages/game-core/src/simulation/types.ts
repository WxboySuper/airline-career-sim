import type { AircraftInstanceId, FlightId, SaveGame } from "@airline-career-sim/shared";

/** Supplies a number in the inclusive range [0, 1) for deterministic simulation. */
export type RandomSource = () => number;

/** Describes the outcome of one scheduled flight on its operating date. */
export type ScheduledFlightOutcome = {
  flightId: FlightId;
  aircraftInstanceId: AircraftInstanceId;
  operatingDate: string;
  operated: boolean;
  delayMinutes: number;
  cancellationReason?: "operations-not-ready" | "aircraft-unavailable" | "mechanical-failure";
  blockTimeActuallyFlownMinutes: number;
  readinessErrors: string[];
};

/** Provides a common day-level result for manual advancement and future catch-up. */
export type ManualTimeAdvanceDayResult = {
  date: string;
  flightOutcomes: ScheduledFlightOutcome[];
};

/** Accepts a save and a span of simulation days, ready for manual advance or catch-up. */
export type ManualTimeAdvanceInput = {
  save: SaveGame;
  startAt: string;
  days: number;
} & ({ seed: number; randomSource?: never } | { seed?: never; randomSource: RandomSource });

/** Returns explicit progress and daily flight details for a manual time advance. */
export type ManualTimeAdvanceResult =
  | {
      ok: true;
      startAt: string;
      endAt: string;
      daysRequested: number;
      daysSimulated: number;
      dayResults: ManualTimeAdvanceDayResult[];
    }
  | {
      ok: false;
      code: "invalid-time-span" | "operations-not-ready";
      message: string;
      startAt: string;
      daysRequested: number;
      daysSimulated: 0;
      readinessErrors: string[];
    };

/** Supplies the save, operating date, and deterministic randomness for a daily run. */
export type FlightOutcomeSimulationInput = {
  save: SaveGame;
  operatingDate: string;
} & ({ seed: number; randomSource?: never } | { seed?: never; randomSource: RandomSource });

/** Reports daily outcomes and the readiness check used to produce them. */
export type FlightOutcomeSimulationResult = {
  operatingDate: string;
  outcomes: ScheduledFlightOutcome[];
  dateError?: string;
  readinessErrors: string[];
  readinessWarnings: string[];
};
