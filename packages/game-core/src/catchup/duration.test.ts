import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, SimulationPace, UserId } from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop } from "../index";
import { calculateCatchUpDuration } from "./duration";
import type { CatchUpResult } from "./types";

const createdAt = "2026-05-11T08:00:00.000Z";

const slowPace: SimulationPace = {
  id: "slow",
  displayName: "Slow",
  realMinutesPerGameDay: 120,
  catchUpEnabled: true,
  catchUpCapGameDays: 3
};

const standardPace: SimulationPace = {
  id: "standard",
  displayName: "Standard",
  realMinutesPerGameDay: 60,
  catchUpEnabled: true,
  catchUpCapGameDays: 7
};

const fastPace: SimulationPace = {
  id: "fast",
  displayName: "Fast",
  realMinutesPerGameDay: 30,
  catchUpEnabled: true,
  catchUpCapGameDays: 14
};

const manualPace: SimulationPace = {
  id: "manual",
  displayName: "Manual",
  realMinutesPerGameDay: 0.0001,
  catchUpEnabled: false
};

const createBaseSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:catchup-duration-test" as UserId,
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
  if (!opening.ok) throw new Error("Could not create catch-up duration test save.");
  return opening.value.finalSave;
};

const createClockedSave = (options: { pace?: SimulationPace; paused?: boolean } = {}): SaveGame => {
  const base = createBaseSave();
  return {
    ...base,
    lastSimulatedAt: createdAt,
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

describe("calculateCatchUpDuration", () => {
  it("converts whole standard game days from the real time that has elapsed", () => {
    const duration = unwrap(
      calculateCatchUpDuration({
        save: createClockedSave(),
        now: plusMinutes(createdAt, 180)
      })
    );

    expect(duration).toMatchObject({
      paceId: "standard",
      uncappedGameDays: 3,
      simulatedGameDays: 3,
      capped: false,
      consumedRealMs: 3 * 3_600_000,
      forfeitedRealMs: 0,
      nextLastSimulatedAt: plusMinutes(createdAt, 180)
    });
  });

  it("carries unconverted real time forward so partial game days are not lost", () => {
    const now = plusMinutes(createdAt, 210);
    const duration = unwrap(calculateCatchUpDuration({ save: createClockedSave(), now }));

    expect(duration.simulatedGameDays).toBe(3);
    expect(duration.nextLastSimulatedAt).toBe(plusMinutes(createdAt, 180));
    expect(duration.nextLastSimulatedAt).not.toBe(now);
  });

  it("gives a fast save more game days than a slow save for the same real time", () => {
    const now = plusMinutes(createdAt, 5 * 60);
    const slow = unwrap(
      calculateCatchUpDuration({ save: createClockedSave({ pace: slowPace }), now })
    );
    const fast = unwrap(
      calculateCatchUpDuration({ save: createClockedSave({ pace: fastPace }), now })
    );

    expect(slow.simulatedGameDays).toBe(2);
    expect(fast.simulatedGameDays).toBe(10);
    expect(fast.simulatedGameDays).toBeGreaterThan(slow.simulatedGameDays);
  });

  it("caps a long absence at the pace limit and forfeits the excess real time", () => {
    const now = plusMinutes(createdAt, 20 * 60);
    const duration = unwrap(
      calculateCatchUpDuration({ save: createClockedSave({ pace: fastPace }), now })
    );

    expect(duration).toMatchObject({
      uncappedGameDays: 40,
      simulatedGameDays: 14,
      capGameDays: 14,
      capped: true
    });
    expect(duration.forfeitedRealMs).toBe(13 * 3_600_000);
    expect(duration.nextLastSimulatedAt).toBe(now);
  });

  it("does not cap catch-up when the pace defines no game-day limit", () => {
    const uncappedPace: SimulationPace = {
      id: "standard",
      displayName: "Standard",
      realMinutesPerGameDay: 60,
      catchUpEnabled: true
    };
    const duration = unwrap(
      calculateCatchUpDuration({
        save: createClockedSave({ pace: uncappedPace }),
        now: plusMinutes(createdAt, 30 * 60)
      })
    );

    expect(duration).toMatchObject({
      simulatedGameDays: 30,
      capGameDays: null,
      capped: false,
      forfeitedRealMs: 0
    });
  });

  it("converts less than one game day into zero days and leaves the clock where it was", () => {
    const duration = unwrap(
      calculateCatchUpDuration({
        save: createClockedSave(),
        now: plusMinutes(createdAt, 20)
      })
    );

    expect(duration.simulatedGameDays).toBe(0);
    expect(duration.consumedRealMs).toBe(0);
    expect(duration.nextLastSimulatedAt).toBe(createdAt);
  });

  it("refuses to convert time on a manual pace, naming the pace as the reason", () => {
    const error = unwrapError(
      calculateCatchUpDuration({
        save: createClockedSave({ pace: manualPace }),
        now: plusMinutes(createdAt, 600)
      })
    );

    expect(error).toMatchObject({
      code: "not-eligible",
      reason: "catch-up-disabled-by-pace"
    });
    expect(error.message).toContain("Manual");
  });

  it("refuses to convert time while the simulation is paused", () => {
    const error = unwrapError(
      calculateCatchUpDuration({
        save: createClockedSave({ paused: true }),
        now: plusMinutes(createdAt, 600)
      })
    );

    expect(error).toMatchObject({ code: "not-eligible", reason: "simulation-paused" });
  });

  it("propagates a regressing clock instead of converting negative time", () => {
    const error = unwrapError(
      calculateCatchUpDuration({
        save: createClockedSave(),
        now: plusMinutes(createdAt, -60)
      })
    );

    expect(error.code).toBe("clock-regressed");
  });
});
