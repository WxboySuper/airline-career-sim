import type { AircraftInstance, ScheduledFlight } from "@airline-career-sim/shared";

import { checkOperationsReadiness } from "../index";
import {
  evaluateAircraftReadiness,
  isAircraftMaintenanceBlocked,
  type AircraftReadinessResult
} from "./aircraftReadiness";
import { buildAircraftLookupIndex, type AircraftLookupIndex } from "./lookupIndex";
import { createSeededRandomSource } from "./random";
import type {
  FlightOutcomeSimulationInput,
  FlightOutcomeSimulationResult,
  RandomSource,
  ScheduledFlightOutcome
} from "./types";

const DAY_CODES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const CONDITION_DELAY_RISK_PER_POINT = 0.004;
const RELIABILITY_DELAY_RISK_PER_POINT = 0.003;

/**
 * Simulates active scheduled flights for one UTC calendar day.
 *
 * Readiness errors prevent all flights from operating. Aircraft condition and type reliability
 * determine mechanical cancellation and delay risk. Provide a seed or a random source so callers
 * can reproduce a run.
 *
 * @param input - Save, operating date, and deterministic random input.
 * @returns The outcomes and readiness details for the requested day.
 */
export const simulateScheduledFlightOutcomesForDay = (
  input: FlightOutcomeSimulationInput
): FlightOutcomeSimulationResult =>
  simulateScheduledFlightOutcomesForDayWithIndex(input, buildAircraftLookupIndex(input.save));

/**
 * Simulates active scheduled flights for one UTC calendar day using a pre-built aircraft lookup index.
 *
 * @param input - Save, operating date, and deterministic random input.
 * @param lookup - Pre-built lookup maps for aircraft instances and aircraft types.
 * @returns The outcomes and readiness details for the requested day.
 */
export const simulateScheduledFlightOutcomesForDayWithIndex = (
  input: FlightOutcomeSimulationInput,
  lookup: AircraftLookupIndex
): FlightOutcomeSimulationResult => {
  const date = parseOperatingDate(input.operatingDate);
  const readiness = checkOperationsReadiness(input.save);
  if (!date) {
    return {
      operatingDate: input.operatingDate,
      outcomes: [],
      dateError: "Operating date must be a valid YYYY-MM-DD date.",
      readinessErrors: readiness.errors,
      readinessWarnings: readiness.warnings
    };
  }

  const random = createRandomSource(input);
  const weekday = DAY_CODES[date.getUTCDay()];
  const outcomes: ScheduledFlightOutcome[] = [];

  for (const schedule of input.save.schedules) {
    if (schedule.status !== "active") continue;
    for (const flight of schedule.flights) {
      if (!isOperatingFlight(flight, weekday)) continue;
      outcomes.push(
        createFlightOutcome(
          lookup,
          flight,
          input.operatingDate,
          readiness.ready,
          readiness.errors,
          random
        )
      );
    }
  }

  return {
    operatingDate: input.operatingDate,
    outcomes,
    readinessErrors: readiness.errors,
    readinessWarnings: readiness.warnings
  };
};

const parseOperatingDate = (value: string): Date | undefined => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString().slice(0, 10) === value ? date : undefined;
};

const isOperatingFlight = (flight: ScheduledFlight, weekday: (typeof DAY_CODES)[number]): boolean =>
  flight.status === "active" && flight.daysOfOperation.includes(weekday);

const createFlightOutcome = (
  lookup: AircraftLookupIndex,
  flight: ScheduledFlight,
  operatingDate: string,
  operationsReady: boolean,
  readinessErrors: string[],
  random: RandomSource
): ScheduledFlightOutcome => {
  const base = {
    flightId: flight.id,
    aircraftInstanceId: flight.aircraftInstanceId,
    operatingDate,
    readinessErrors: operationsReady ? [] : [...readinessErrors]
  };

  const aircraft = lookup.aircraftById.get(flight.aircraftInstanceId);
  const aircraftType = aircraft ? lookup.aircraftTypesById.get(aircraft.aircraftTypeId) : undefined;
  if (aircraft && isAircraftMaintenanceBlocked(aircraft.maintenanceStatus)) {
    return cancelledOutcome(base, "aircraft-unavailable");
  }

  if (!operationsReady) {
    return cancelledOutcome(base, "operations-not-ready");
  }

  if (!aircraft || !aircraftType) {
    return cancelledOutcome(base, "aircraft-unavailable");
  }

  const readiness = evaluateAircraftReadiness(aircraft, aircraftType);
  return evaluateMechanicalOutcome(base, flight, aircraft, readiness, random);
};

const cancelledOutcome = (
  base: Omit<ScheduledFlightOutcome, "operated" | "delayMinutes" | "blockTimeActuallyFlownMinutes">,
  reason: NonNullable<ScheduledFlightOutcome["cancellationReason"]>
): ScheduledFlightOutcome => ({
  ...base,
  operated: false,
  delayMinutes: 0,
  cancellationReason: reason,
  blockTimeActuallyFlownMinutes: 0
});

const evaluateMechanicalOutcome = (
  base: Omit<ScheduledFlightOutcome, "operated" | "delayMinutes" | "blockTimeActuallyFlownMinutes">,
  flight: ScheduledFlight,
  aircraft: AircraftInstance,
  readiness: AircraftReadinessResult,
  random: RandomSource
): ScheduledFlightOutcome => {
  if (random() < readiness.cancellationRisk) {
    return cancelledOutcome(base, "mechanical-failure");
  }

  const delayRisk =
    (100 - clampScore(aircraft.condition)) * CONDITION_DELAY_RISK_PER_POINT +
    (100 - readiness.effectiveReliability) * RELIABILITY_DELAY_RISK_PER_POINT;
  const delayMinutes = random() < delayRisk ? 15 + Math.floor(random() * 46) : 0;
  return {
    ...base,
    operated: true,
    delayMinutes,
    blockTimeActuallyFlownMinutes: flight.blockTimeMinutes
  };
};

const clampScore = (value: number): number => Math.max(0, Math.min(100, value));

const createRandomSource = (input: FlightOutcomeSimulationInput): RandomSource => {
  if (input.randomSource) return input.randomSource;
  return createSeededRandomSource(input.seed);
};
