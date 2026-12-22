import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, UserId } from "@airline-career-sim/shared";

import { checkOperationsReadiness, runActOneOpeningCoreLoop } from "../index";
import { runOperatingDay } from "./operatingDay";
import { createSeededRandomSource } from "./random";

const createdAt = "2026-05-11T08:00:00.000Z";

const createOperatingSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:operating-day-test" as UserId,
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
  if (!opening.ok) throw new Error("Could not create operating-day test save.");
  const save = opening.value.finalSave;
  return {
    ...save,
    schedules: save.schedules.map((schedule) => ({
      ...schedule,
      status: "active",
      flights: schedule.flights.map((flight) => ({ ...flight, status: "active" }))
    }))
  };
};

const unwrapDay = (result: ReturnType<typeof runOperatingDay>) => {
  if (!result.ok) throw new Error(`Expected a simulated day, got: ${result.message}`);
  return result;
};

describe("runOperatingDay", () => {
  it("starts from a save that is ready to operate, so the day tests real flying", () => {
    expect(checkOperationsReadiness(createOperatingSave()).ready).toBe(true);
  });

  it("records flight finances and aircraft wear for flights that operate", () => {
    const save = createOperatingSave();
    const day = unwrapDay(runOperatingDay(save, "2026-05-11", () => 0.999999));

    const operatedFlights = day.report.flights.filter((flight) => flight.status !== "cancelled");
    expect(operatedFlights.length).toBeGreaterThan(0);
    expect(day.save.financeState.transactionHistory.length).toBeGreaterThan(
      save.financeState.transactionHistory.length
    );
    expect(day.save.aircraft[0]?.flightHours).toBeGreaterThan(save.aircraft[0]?.flightHours ?? 0);
    expect(day.save.aircraft[0]?.condition).toBeLessThan(save.aircraft[0]?.condition ?? 0);
  });

  it("reports totals that match the cash change the day recorded", () => {
    const save = createOperatingSave();
    const day = unwrapDay(runOperatingDay(save, "2026-05-11", createSeededRandomSource(7)));

    expect(day.save.airline.cash - save.airline.cash).toBe(day.report.totals.net);
    expect(day.report.date).toBe("2026-05-11");
  });

  it("leaves schedules, routes, and the aircraft roster untouched", () => {
    const save = createOperatingSave();
    const day = unwrapDay(runOperatingDay(save, "2026-05-11", createSeededRandomSource(7)));

    expect(day.save.schedules).toEqual(save.schedules);
    expect(day.save.routes).toEqual(save.routes);
    expect(day.save.aircraft.map((aircraft) => aircraft.id)).toEqual(
      save.aircraft.map((aircraft) => aircraft.id)
    );
  });

  it("does not mutate the save it was given", () => {
    const save = createOperatingSave();
    const snapshot = structuredClone(save);

    runOperatingDay(save, "2026-05-11", createSeededRandomSource(7));

    expect(save).toEqual(snapshot);
  });

  it("returns a failure instead of a day when the operating date is not a real date", () => {
    const result = runOperatingDay(createOperatingSave(), "2026-02-30", () => 0.5);

    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("Expected a failed operating day.");
    expect(result.message).toMatch(/YYYY-MM-DD/);
  });
});
