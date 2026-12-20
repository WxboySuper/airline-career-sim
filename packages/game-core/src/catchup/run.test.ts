import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, SimulationPace, UserId } from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop } from "../index";
import { runOperatingDay } from "../simulation/operatingDay";
import { createSeededRandomSource } from "../simulation/random";
import { runOperationsCatchUp } from "./run";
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

type FixtureOptions = { pace?: SimulationPace; paused?: boolean };

const createOperatingSave = (options: FixtureOptions = {}): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:catchup-run-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kalo" as AirportId,
    createdAt,
    currentGameTime: createdAt,
    destinationAirportId: "airport:kmcw" as AirportId,
    firstDepartureTimeLocal: "08:00",
    turnTimeMinutes: 30
  });
  if (!opening.ok) throw new Error("Could not create catch-up run test save.");
  const save = opening.value.finalSave;
  return {
    ...save,
    lastSimulatedAt: createdAt,
    simulationPace: options.pace ?? standardPace,
    simulationConfig: { ...save.simulationConfig, paused: options.paused ?? false },
    schedules: save.schedules.map((schedule) => ({
      ...schedule,
      status: "active",
      flights: schedule.flights.map((flight) => ({ ...flight, status: "active" }))
    }))
  };
};

const plusHours = (iso: string, hours: number): string =>
  new Date(Date.parse(iso) + hours * 3_600_000).toISOString();

const unwrap = <TValue>(result: CatchUpResult<TValue>): TValue => {
  if (!result.ok) throw new Error(`Expected catch-up success, got: ${result.error.message}`);
  return result.value;
};

const unwrapError = <TValue>(result: CatchUpResult<TValue>) => {
  if (result.ok) throw new Error("Expected catch-up failure, got success.");
  return result.error;
};

/**
 * Captures every part of a save that catch-up must never change strategically: fleet ownership,
 * routes, schedules, contracts, objectives, inbox, and story state. Cash and the aircraft's
 * usage fields are excluded because operations are expected to move them.
 */
const strategicState = (save: SaveGame) => ({
  aircraftIds: save.aircraft.map((aircraft) => aircraft.id),
  aircraftTypes: save.aircraftTypes,
  routes: save.routes,
  schedules: save.schedules,
  contracts: save.contracts,
  objectives: save.objectives,
  objectiveProgress: save.objectiveProgress,
  inboxMessages: save.inboxMessages,
  storyState: save.storyState,
  featureUnlocks: save.featureUnlocks,
  airlineRouteIds: save.airline.routeIds,
  airlineAircraftIds: save.airline.aircraftIds,
  airlineContractIds: save.airline.contractIds,
  airlineObjectiveProgressIds: save.airline.objectiveProgressIds
});

describe("runOperationsCatchUp", () => {
  it("produces the same save and reports as running the manual day once per catch-up day", () => {
    const save = createOperatingSave();
    const now = plusHours(createdAt, 3);

    const catchUp = unwrap(runOperationsCatchUp({ save, now, seed: 20260511 }));

    const random = createSeededRandomSource(20260511);
    const manualReports = [];
    let manualSave = save;
    for (const date of ["2026-05-11", "2026-05-12", "2026-05-13"]) {
      const day = runOperatingDay(manualSave, date, random);
      if (!day.ok) throw new Error(`Manual day failed: ${day.message}`);
      manualSave = day.save;
      manualReports.push(day.report);
    }

    expect(catchUp.daysSimulated).toBe(3);
    expect(catchUp.reports).toEqual(manualReports);
    expect(catchUp.save.financeState).toEqual(manualSave.financeState);
    expect(catchUp.save.aircraft).toEqual(manualSave.aircraft);
  });

  it("gives the same result for the same seed, so catch-up can be reproduced", () => {
    const save = createOperatingSave();
    const now = plusHours(createdAt, 2);

    expect(runOperationsCatchUp({ save, now, seed: 5 })).toEqual(
      runOperationsCatchUp({ save, now, seed: 5 })
    );
  });

  it("follows the random source the caller supplies rather than inventing its own", () => {
    const save = createOperatingSave();
    const now = plusHours(createdAt, 1);

    const lucky = unwrap(runOperationsCatchUp({ save, now, randomSource: () => 0.999999 }));
    const unlucky = unwrap(runOperationsCatchUp({ save, now, randomSource: () => 0 }));

    const luckyFlights = lucky.reports[0]?.flights ?? [];
    const unluckyFlights = unlucky.reports[0]?.flights ?? [];
    expect(luckyFlights.length).toBeGreaterThan(0);
    expect(luckyFlights.some((flight) => flight.status === "cancelled")).toBe(false);
    expect(unluckyFlights.length).toBeGreaterThan(0);
    expect(
      unluckyFlights.every((flight) => flight.cancellationReason === "mechanical-failure")
    ).toBe(true);
  });

  it("moves game time and the real-time anchor forward by the simulated days", () => {
    const save = createOperatingSave();
    const now = plusHours(createdAt, 2);

    const catchUp = unwrap(runOperationsCatchUp({ save, now, seed: 1 }));

    expect(catchUp.daysSimulated).toBe(2);
    expect(catchUp.save.currentGameTime).toBe("2026-05-13T08:00:00.000Z");
    expect(catchUp.save.simulationConfig.currentGameTime).toBe("2026-05-13T08:00:00.000Z");
    expect(catchUp.save.lastSimulatedAt).toBe(now);
    expect(catchUp.save.airline.lastSimulatedAt).toBe(now);
    expect(catchUp.nextLastSimulatedAt).toBe(now);
  });

  it("dates each report from the save's current game day, one day apart", () => {
    const catchUp = unwrap(
      runOperationsCatchUp({ save: createOperatingSave(), now: plusHours(createdAt, 3), seed: 1 })
    );

    expect(catchUp.reports.map((report) => report.date)).toEqual([
      "2026-05-11",
      "2026-05-12",
      "2026-05-13"
    ]);
  });

  it("keeps the leftover real time from a partial day so no progress is lost", () => {
    const save = createOperatingSave();
    const now = plusHours(createdAt, 1.5);

    const catchUp = unwrap(runOperationsCatchUp({ save, now, seed: 1 }));

    expect(catchUp.daysSimulated).toBe(1);
    expect(catchUp.nextLastSimulatedAt).toBe(plusHours(createdAt, 1));
    expect(catchUp.save.lastSimulatedAt).toBe(plusHours(createdAt, 1));
  });

  it("stops at the pace cap and forfeits the excess real time", () => {
    const save = createOperatingSave();
    const now = plusHours(createdAt, 10);

    const catchUp = unwrap(runOperationsCatchUp({ save, now, seed: 1 }));

    expect(catchUp.daysSimulated).toBe(7);
    expect(catchUp.reports).toHaveLength(7);
    expect(catchUp.nextLastSimulatedAt).toBe(now);
  });

  it("runs operations only: it never changes fleet, routes, schedules, contracts, or objectives", () => {
    const save = createOperatingSave();
    const catchUp = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 4), seed: 11 }));

    expect(strategicState(catchUp.save)).toEqual(strategicState(save));
  });

  it("does not buy or lease aircraft, open routes, accept contracts, or complete objectives", () => {
    const save = createOperatingSave();
    const catchUp = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 5), seed: 12 }));

    expect(catchUp.save.aircraft.length).toBe(save.aircraft.length);
    expect(catchUp.save.routes.length).toBe(save.routes.length);
    expect(catchUp.save.contracts.length).toBe(save.contracts.length);
    expect(catchUp.save.objectiveProgress).toEqual(save.objectiveProgress);
  });

  it("refuses a save whose pace has catch-up disabled", () => {
    const error = unwrapError(
      runOperationsCatchUp({
        save: createOperatingSave({ pace: manualPace }),
        now: plusHours(createdAt, 3),
        seed: 1
      })
    );

    expect(error.code).toBe("not-eligible");
    expect(error.reason).toBe("catch-up-disabled-by-pace");
  });

  it("refuses a paused save, so paused time never turns into catch-up", () => {
    const error = unwrapError(
      runOperationsCatchUp({
        save: createOperatingSave({ paused: true }),
        now: plusHours(createdAt, 3),
        seed: 1
      })
    );

    expect(error.code).toBe("not-eligible");
    expect(error.reason).toBe("simulation-paused");
  });

  it("refuses when less than one full game day has passed", () => {
    const error = unwrapError(
      runOperationsCatchUp({
        save: createOperatingSave(),
        now: plusHours(createdAt, 0.5),
        seed: 1
      })
    );

    expect(error.code).toBe("not-eligible");
    expect(error.message).toMatch(/Less than one in-game day/);
  });

  it("refuses a clock that runs backwards rather than simulating negative time", () => {
    const error = unwrapError(
      runOperationsCatchUp({
        save: createOperatingSave(),
        now: plusHours(createdAt, -3),
        seed: 1
      })
    );

    expect(error.code).toBe("clock-regressed");
  });

  it("refuses an unreadable current time, naming the field that is wrong", () => {
    const save = { ...createOperatingSave(), currentGameTime: "not-a-date" };
    const error = unwrapError(
      runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed: 1 })
    );

    expect(error.code).toBe("invalid-timestamp");
    expect(error.message).toMatch(/currentGameTime/);
  });
});
