import type { AircraftInstance, ScheduledFlight } from "@airline-career-sim/shared";

import { checkOperationsReadiness } from "../index";
import type {
  FlightOutcomeSimulationInput,
  FlightOutcomeSimulationResult,
  RandomSource,
  ScheduledFlightOutcome
} from "./types";

const DAY_CODES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
const UNAVAILABLE_MAINTENANCE_STATUSES = new Set(["grounded", "in-maintenance"]);
const CONDITION_CANCELLATION_RISK_PER_POINT = 0.002;
const RELIABILITY_CANCELLATION_RISK_PER_POINT = 0.001;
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
          input.save,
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
  save: FlightOutcomeSimulationInput["save"],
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

  const aircraft = save.aircraft.find((item) => item.id === flight.aircraftInstanceId);
  const aircraftType = aircraft
    ? save.aircraftTypes.find((item) => item.id === aircraft.aircraftTypeId)
    : undefined;
  if (aircraft && isAircraftUnavailable(aircraft)) {
    return cancelledOutcome(base, "aircraft-unavailable");
  }

  if (!operationsReady) {
    return cancelledOutcome(base, "operations-not-ready");
  }

  if (!aircraft || !aircraftType) {
    return cancelledOutcome(base, "aircraft-unavailable");
  }

  return evaluateMechanicalOutcome(base, flight, aircraft, aircraftType.reliabilityRating, random);
};

const isAircraftUnavailable = (aircraft: AircraftInstance): boolean =>
  UNAVAILABLE_MAINTENANCE_STATUSES.has(aircraft.maintenanceStatus);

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
  typeReliability: number,
  random: RandomSource
): ScheduledFlightOutcome => {
  const reliability = clampScore(typeReliability + aircraft.reliabilityModifier);
  const cancellationRisk =
    (100 - aircraft.condition) * CONDITION_CANCELLATION_RISK_PER_POINT +
    (100 - reliability) * RELIABILITY_CANCELLATION_RISK_PER_POINT;
  if (random() < cancellationRisk) {
    return cancelledOutcome(base, "mechanical-failure");
  }

  const delayRisk =
    (100 - aircraft.condition) * CONDITION_DELAY_RISK_PER_POINT +
    (100 - reliability) * RELIABILITY_DELAY_RISK_PER_POINT;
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

  let state = input.seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
};
