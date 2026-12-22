import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, SimulationPace, UserId } from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop } from "../index";
import { getCatchUpEligibility } from "./eligibility";
import type { CatchUpResult } from "./types";

const createdAt = "2026-05-11T08:00:00.000Z";

const standardPace: SimulationPace = {
  id: "standard",
  displayName: "Standard",
  realMinutesPerGameDay: 60,
  catchUpEnabled: true,
  catchUpCapGameDays: 7
};

const manualPace: SimulationPace = {
  id: "manual",
  displayName: "Manual",
  realMinutesPerGameDay: 0.0001,
  catchUpEnabled: false
};

const createBaseSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:catchup-eligibility-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kccy" as AirportId,
    createdAt,
    currentGameTime: createdAt,
    destinationAirportId: "airport:kmcw" as AirportId,
    firstDepartureTimeLocal: "08:00",
    turnTimeMinutes: 30
  });
  if (!opening.ok) throw new Error("Could not create catch-up test save.");
  return opening.value.finalSave;
};

const createClockedSave = (
  options: { pace?: SimulationPace; paused?: boolean; lastSimulatedAt?: string } = {}
): SaveGame => {
  const base = createBaseSave();
  return {
    ...base,
    lastSimulatedAt: options.lastSimulatedAt ?? createdAt,
    simulationPace: options.pace ?? standardPace,
    simulationConfig: { ...base.simulationConfig, paused: options.paused ?? false }
  };
};

const plusMinutes = (iso: string, minutes: number): string =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

const unwrap = <TValue>(result: CatchUpResult<TValue>): TValue => {
  if (!result.ok) throw new Error(`Expected success, got: ${result.error.message}`);
  return result.value;
};

const unwrapError = <TValue>(result: CatchUpResult<TValue>) => {
  if (result.ok) throw new Error("Expected a failure, got success.");
  return result.error;
};

describe("getCatchUpEligibility", () => {
  it("makes a standard save eligible once one full game day of real time has passed", () => {
    const value = unwrap(
      getCatchUpEligibility({ save: createClockedSave(), now: plusMinutes(createdAt, 60) })
    );

    expect(value).toEqual({ eligible: true, paceId: "standard", realElapsedMs: 3_600_000 });
  });

  it("keeps a save ineligible when less than one full game day of real time has passed", () => {
    const value = unwrap(
      getCatchUpEligibility({ save: createClockedSave(), now: plusMinutes(createdAt, 59) })
    );

    expect(value).toMatchObject({
      eligible: false,
      reason: "less-than-one-game-day-elapsed"
    });
  });

  it("never offers catch-up on a manual pace, however long the player is away", () => {
    const value = unwrap(
      getCatchUpEligibility({
        save: createClockedSave({ pace: manualPace }),
        now: plusMinutes(createdAt, 60 * 24 * 30)
      })
    );

    expect(value).toMatchObject({ eligible: false, reason: "catch-up-disabled-by-pace" });
  });

  it("does not accrue catch-up time while the simulation is paused", () => {
    const value = unwrap(
      getCatchUpEligibility({
        save: createClockedSave({ paused: true }),
        now: plusMinutes(createdAt, 600)
      })
    );

    expect(value).toMatchObject({ eligible: false, reason: "simulation-paused" });
  });

  it("treats the pace rule as a hard block even when the gap is also too short", () => {
    const value = unwrap(
      getCatchUpEligibility({
        save: createClockedSave({ pace: manualPace }),
        now: plusMinutes(createdAt, 1)
      })
    );

    expect(value).toMatchObject({ eligible: false, reason: "catch-up-disabled-by-pace" });
  });

  it("reports a current time earlier than the last simulated time as an explicit clock error", () => {
    const error = unwrapError(
      getCatchUpEligibility({ save: createClockedSave(), now: plusMinutes(createdAt, -1) })
    );

    expect(error.code).toBe("clock-regressed");
    expect(error.message).toContain("device clock");
  });

  it("names the now field when the current timestamp cannot be parsed", () => {
    const error = unwrapError(
      getCatchUpEligibility({ save: createClockedSave(), now: "not-a-date" })
    );

    expect(error.code).toBe("invalid-timestamp");
    expect(error.message).toContain("now");
  });

  it("names lastSimulatedAt when the stored timestamp cannot be parsed", () => {
    const error = unwrapError(
      getCatchUpEligibility({
        save: createClockedSave({ lastSimulatedAt: "garbage" }),
        now: createdAt
      })
    );

    expect(error.code).toBe("invalid-timestamp");
    expect(error.message).toContain("lastSimulatedAt");
  });
});
