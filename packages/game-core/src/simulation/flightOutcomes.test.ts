import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, UserId } from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop, simulateScheduledFlightOutcomesForDay } from "../index";

const createScheduledSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:flight-outcomes-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kalo" as AirportId,
    createdAt: "2026-05-11T08:00:00.000Z",
    currentGameTime: "2026-05-11T08:00:00.000Z",
    destinationAirportId: "airport:kmcw" as AirportId,
    firstDepartureTimeLocal: "08:00",
    turnTimeMinutes: 30
  });
  if (!opening.ok) throw new Error("Could not create scheduled test save.");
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

describe("simulateScheduledFlightOutcomesForDay", () => {
  it("repeats the same outcomes for the same seed", () => {
    const save = createScheduledSave();
    const input = { save, operatingDate: "2026-05-11", seed: 20260511 };

    expect(simulateScheduledFlightOutcomesForDay(input)).toEqual(
      simulateScheduledFlightOutcomesForDay(input)
    );
  });

  it("operates reliable aircraft more often than aircraft in poor condition", () => {
    const save = createScheduledSave();
    const aircraft = save.aircraft[0];
    const aircraftType = save.aircraftTypes.find((item) => item.id === aircraft?.aircraftTypeId);
    if (!aircraft || !aircraftType) throw new Error("Scheduled aircraft data is missing.");

    const poorConditionSave = {
      ...save,
      aircraft: save.aircraft.map((item) =>
        item.id === aircraft.id ? { ...item, condition: 15, reliabilityModifier: -35 } : item
      ),
      aircraftTypes: save.aircraftTypes.map((item) =>
        item.id === aircraftType.id ? { ...item, reliabilityRating: 20 } : item
      )
    };

    let reliableCancellations = 0;
    let poorCancellations = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const reliable = simulateScheduledFlightOutcomesForDay({
        save,
        operatingDate: "2026-05-11",
        seed
      });
      const poor = simulateScheduledFlightOutcomesForDay({
        save: poorConditionSave,
        operatingDate: "2026-05-11",
        seed
      });
      reliableCancellations += reliable.outcomes.filter((outcome) => !outcome.operated).length;
      poorCancellations += poor.outcomes.filter((outcome) => !outcome.operated).length;
    }

    expect(poorCancellations).toBeGreaterThan(reliableCancellations);
  });

  it("keeps low-condition available aircraft schedulable but raises mechanical cancellation risk", () => {
    const save = createScheduledSave();
    const lowConditionSave = {
      ...save,
      aircraft: save.aircraft.map((aircraft) => ({ ...aircraft, condition: 0 }))
    };
    const randomSource = () => 0.15;

    const healthy = simulateScheduledFlightOutcomesForDay({
      save,
      operatingDate: "2026-05-11",
      randomSource
    });
    const lowCondition = simulateScheduledFlightOutcomesForDay({
      save: lowConditionSave,
      operatingDate: "2026-05-11",
      randomSource
    });

    expect(healthy.outcomes[0]?.operated).toBe(true);
    expect(lowCondition.readinessErrors).toEqual([]);
    expect(lowCondition.outcomes[0]).toMatchObject({
      operated: false,
      cancellationReason: "mechanical-failure"
    });
  });

  it("delays poor-condition aircraft more often than reliable aircraft", () => {
    const save = createScheduledSave();
    const aircraft = save.aircraft[0];
    const aircraftType = save.aircraftTypes.find((item) => item.id === aircraft?.aircraftTypeId);
    if (!aircraft || !aircraftType) throw new Error("Scheduled aircraft data is missing.");
    const poorConditionSave = {
      ...save,
      aircraft: save.aircraft.map((item) =>
        item.id === aircraft.id ? { ...item, condition: 15, reliabilityModifier: -35 } : item
      ),
      aircraftTypes: save.aircraftTypes.map((item) =>
        item.id === aircraftType.id ? { ...item, reliabilityRating: 20 } : item
      )
    };
    const randomSource = () => 0.5;
    const reliable = simulateScheduledFlightOutcomesForDay({
      save,
      operatingDate: "2026-05-11",
      randomSource
    });
    const poor = simulateScheduledFlightOutcomesForDay({
      save: poorConditionSave,
      operatingDate: "2026-05-11",
      randomSource
    });

    expect(reliable.outcomes.every((outcome) => outcome.delayMinutes === 0)).toBe(true);
    expect(poor.outcomes.every((outcome) => outcome.delayMinutes > 0)).toBe(true);
  });

  it("does not operate scheduled flights when operations readiness fails", () => {
    const save = createScheduledSave();
    const notReadySave = { ...save, routes: [] };
    const result = simulateScheduledFlightOutcomesForDay({
      save: notReadySave,
      operatingDate: "2026-05-11",
      seed: 1
    });

    expect(result.readinessErrors.length).toBeGreaterThan(0);
    expect(result.outcomes.length).toBeGreaterThan(0);
    expect(result.outcomes.every((outcome) => !outcome.operated)).toBe(true);
    expect(result.outcomes[0]?.cancellationReason).toBe("operations-not-ready");
  });

  it("reports aircraft unavailability when a grounded aircraft makes readiness fail", () => {
    const save = createScheduledSave();
    const groundedSave = {
      ...save,
      aircraft: save.aircraft.map((aircraft) => ({
        ...aircraft,
        maintenanceStatus: "grounded" as const
      }))
    };

    const result = simulateScheduledFlightOutcomesForDay({
      save: groundedSave,
      operatingDate: "2026-05-11",
      seed: 1
    });

    expect(result.readinessErrors).toContainEqual(
      expect.stringMatching(/grounded or in maintenance/)
    );
    expect(result.outcomes[0]).toMatchObject({
      operated: false,
      cancellationReason: "aircraft-unavailable",
      blockTimeActuallyFlownMinutes: 0
    });
  });

  it("reports actual flown block time, delay, and zero block time for cancellations", () => {
    const save = createScheduledSave();
    const delayed = simulateScheduledFlightOutcomesForDay({
      save,
      operatingDate: "2026-05-11",
      randomSource: () => 0.1
    });
    const flight = save.schedules[0]?.flights[0];

    expect(flight).toBeDefined();
    expect(delayed.outcomes[0]).toMatchObject({
      operated: true,
      delayMinutes: 19,
      blockTimeActuallyFlownMinutes: flight?.blockTimeMinutes
    });

    const groundedSave = {
      ...save,
      aircraft: save.aircraft.map((aircraft) => ({
        ...aircraft,
        maintenanceStatus: "grounded" as const
      }))
    };
    const grounded = simulateScheduledFlightOutcomesForDay({
      save: groundedSave,
      operatingDate: "2026-05-11",
      seed: 1
    });
    expect(grounded.outcomes[0]).toMatchObject({
      operated: false,
      cancellationReason: "aircraft-unavailable",
      blockTimeActuallyFlownMinutes: 0
    });
  });

  it("returns no outcomes for invalid dates or flights not scheduled that weekday", () => {
    const save = createScheduledSave();
    const noSundayFlights = {
      ...save,
      schedules: save.schedules.map((schedule) => ({
        ...schedule,
        flights: schedule.flights.map((flight) => ({
          ...flight,
          daysOfOperation: ["mon"] as const
        }))
      }))
    };

    const invalidDate = simulateScheduledFlightOutcomesForDay({
      save,
      operatingDate: "2026-02-30",
      seed: 1
    });
    expect(invalidDate.outcomes).toEqual([]);
    expect(invalidDate.dateError).toContain("valid YYYY-MM-DD");
    expect(() =>
      simulateScheduledFlightOutcomesForDay({
        save,
        operatingDate: "0000-00-00",
        seed: 1
      })
    ).not.toThrow();
    expect(
      simulateScheduledFlightOutcomesForDay({
        save: noSundayFlights,
        operatingDate: "2026-05-17",
        seed: 1
      }).outcomes
    ).toEqual([]);
  });
});
