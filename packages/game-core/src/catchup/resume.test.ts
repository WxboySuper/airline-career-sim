import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, SimulationPace, UserId } from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop } from "../index";
import { calculateCatchUpDuration } from "./duration";
import { pauseSimulation, resumeSimulation } from "./resume";
import type { CatchUpResult } from "./types";

const createdAt = "2026-05-11T08:00:00.000Z";

const standardPace: SimulationPace = {
  id: "standard",
  displayName: "Standard",
  realMinutesPerGameDay: 60,
  catchUpEnabled: true,
  catchUpCapGameDays: 7
};

const createPausedSave = (paused: boolean): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:resume-test" as UserId,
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
  if (!opening.ok) throw new Error("Could not create resume test save.");
  const save = opening.value.finalSave;
  return {
    ...save,
    lastSimulatedAt: createdAt,
    simulationPace: standardPace,
    simulationConfig: { ...save.simulationConfig, paused }
  };
};

const plusHours = (iso: string, hours: number): string =>
  new Date(Date.parse(iso) + hours * 3_600_000).toISOString();

const unwrap = <TValue>(result: CatchUpResult<TValue>): TValue => {
  if (!result.ok) throw new Error(`Expected success, got: ${result.error.message}`);
  return result.value;
};

describe("resumeSimulation", () => {
  it("unpauses the save and rebases its anchor to the resume time", () => {
    const resumeAt = plusHours(createdAt, 48);

    const resumed = unwrap(resumeSimulation(createPausedSave(true), resumeAt));

    expect(resumed.simulationConfig.paused).toBe(false);
    expect(resumed.lastSimulatedAt).toBe(resumeAt);
    expect(resumed.airline.lastSimulatedAt).toBe(resumeAt);
  });

  it("stops the paused time from turning into catch-up after the save resumes", () => {
    const resumeAt = plusHours(createdAt, 48);
    const resumed = unwrap(resumeSimulation(createPausedSave(true), resumeAt));

    const laterOpen = plusHours(resumeAt, 2);
    const duration = unwrap(calculateCatchUpDuration({ save: resumed, now: laterOpen }));

    expect(duration.simulatedGameDays).toBe(2);
    expect(duration.realElapsedMs).toBe(2 * 3_600_000);
  });

  it("leaves a running save unchanged, so resuming cannot forfeit accrued time", () => {
    const running = createPausedSave(false);

    const result = unwrap(resumeSimulation(running, plusHours(createdAt, 5)));

    expect(result).toEqual(running);
  });

  it("does not mutate the paused save it was given", () => {
    const paused = createPausedSave(true);
    const snapshot = structuredClone(paused);

    resumeSimulation(paused, plusHours(createdAt, 5));

    expect(paused).toEqual(snapshot);
  });

  it("refuses a resume time that is not a valid timestamp", () => {
    const result = resumeSimulation(createPausedSave(true), "tomorrow morning");

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected a failed resume.");
    expect(result.error.code).toBe("invalid-timestamp");
    expect(result.error.message).toMatch(/now/);
  });
});

describe("pauseSimulation", () => {
  it("pauses a running save without changing its timestamps", () => {
    const running = createPausedSave(false);
    const pauseAt = plusHours(createdAt, 48);

    const paused = pauseSimulation({ ...running, lastSimulatedAt: pauseAt });

    expect(paused.simulationConfig.paused).toBe(true);
    expect(paused.lastSimulatedAt).toBe(pauseAt);
    expect(paused.airline.lastSimulatedAt).toBe(running.airline.lastSimulatedAt);
    expect(paused.currentGameTime).toBe(running.currentGameTime);
  });

  it("returns an already paused save unchanged", () => {
    const paused = createPausedSave(true);

    expect(pauseSimulation(paused)).toBe(paused);
  });

  it("does not mutate the running save it pauses", () => {
    const running = createPausedSave(false);
    const snapshot = structuredClone(running);

    const paused = pauseSimulation(running);

    expect(running).toEqual(snapshot);
    expect(paused).not.toBe(running);
  });
});
