import { describe, expect, it } from "vitest";

import type { AircraftInstanceId, AirportId, SaveGame, UserId } from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop } from "../index";
import { activateSchedule } from "../scheduling/activation";
import { buildCatchUpReport } from "../catchup/report";
import { runOperationsCatchUp } from "../catchup/run";
import { buildOperationsReportRecord, recordDailyOperationsReport } from "./operationsReportRecord";
import { calculateFlightPassengers } from "./revenue";
import type { DailyOperationsReport } from "./dailyReport";
import type { ScheduledFlightOutcome } from "./types";

const createdAt = "2026-05-11T08:00:00.000Z";

const createScheduledSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:report-record-test" as UserId,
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
  if (!opening.ok) throw new Error("Could not create operating save.");
  const activated = activateSchedule(opening.value.finalSave, opening.value.createdSchedule.id);
  if (!activated.ok) throw new Error("Could not activate operating schedule.");
  return activated.value;
};

const makeReport = (overrides: Partial<DailyOperationsReport> = {}): DailyOperationsReport => ({
  date: "2026-05-12",
  flights: [],
  totals: { revenue: 0, operatingCost: 0, maintenanceCost: 0, net: 0 },
  passengersCarried: 0,
  aircraftConditionChanges: [],
  notableEvents: [],
  ...overrides
});

describe("calculateFlightPassengers", () => {
  it("derives passenger load from capacity and route market interest", () => {
    const save = createScheduledSave();
    const outcome: ScheduledFlightOutcome = {
      flightId: save.schedules[0]?.flights[0]?.id ?? ("flight:missing" as never),
      aircraftInstanceId: save.aircraft[0]?.id ?? ("aircraft:missing" as never),
      operatingDate: "2026-05-12",
      operated: true,
      delayMinutes: 0,
      blockTimeActuallyFlownMinutes: 45,
      readinessErrors: []
    };
    const route = save.routes[0];
    const aircraft = save.aircraft[0];
    const aircraftType = save.aircraftTypes.find((type) => type.id === aircraft?.aircraftTypeId);
    if (!route || !aircraft || !aircraftType) throw new Error("Fixture is missing route data.");
    const expected = Math.min(
      aircraftType.capacity,
      Math.floor((aircraftType.capacity * route.marketPlaceholder.localPassengerInterest) / 100)
    );

    expect(calculateFlightPassengers(save, outcome)).toBe(expected);
    expect(calculateFlightPassengers(save, { ...outcome, operated: false })).toBe(0);
    expect(
      calculateFlightPassengers(save, {
        ...outcome,
        flightId: "flight:missing" as ScheduledFlightOutcome["flightId"]
      })
    ).toBe(0);
    expect(
      calculateFlightPassengers(save, {
        ...outcome,
        aircraftInstanceId: "aircraft:missing" as AircraftInstanceId
      })
    ).toBe(0);
  });
});

describe("operations report records", () => {
  it("builds a persisted report from a real simulated day", () => {
    const pausedSave = createScheduledSave();
    const saveBefore: SaveGame = {
      ...pausedSave,
      simulationConfig: { ...pausedSave.simulationConfig, paused: false }
    };
    const catchUp = runOperationsCatchUp({
      save: saveBefore,
      now: "2026-05-15T08:00:00.000Z",
      seed: 7
    });
    if (!catchUp.ok) throw new Error(catchUp.error.message);
    const day = catchUp.value.reports[0];
    if (!day) throw new Error("Expected at least one simulated day.");
    const saveAfter = catchUp.value.save;

    const record = buildOperationsReportRecord(saveAfter, day);

    expect(record).toMatchObject({
      id: `report:${saveAfter.id.replace(/^save:/, "")}-${day.date}`,
      reportType: "daily-summary",
      createdAt: saveAfter.currentGameTime,
      simulatedTimeRange: {
        startsAt: `${day.date}T00:00:00.000Z`,
        endsAt: new Date(Date.parse(`${day.date}T00:00:00.000Z`) + 86_400_000).toISOString()
      },
      flightsOperated: day.flights.filter((flight) => flight.status !== "cancelled").length,
      passengersCarried: day.passengersCarried,
      revenue: day.totals.revenue,
      costs: day.totals.operatingCost + day.totals.maintenanceCost,
      profitLoss: day.totals.net,
      contractProgress: [],
      objectiveProgress: [],
      warnings: day.notableEvents
    });
    expect(record.reliability).toBeGreaterThanOrEqual(0);
    expect(record.reliability).toBeLessThanOrEqual(100);
    expect(record.aircraftConditionChanges).toEqual(
      day.aircraftConditionChanges.map((change) => ({
        aircraftId: change.aircraftInstanceId,
        conditionBefore: change.conditionBefore,
        conditionAfter: change.conditionAfter
      }))
    );
    const aggregate = buildCatchUpReport({ saveBefore, result: catchUp.value });
    expect(aggregate.totals.revenue).toBeGreaterThanOrEqual(record.revenue);
  });

  it("computes reliability from flight statuses and handles empty days", () => {
    const save = createScheduledSave();
    const cancelledOnly = makeReport({
      flights: [
        {
          flightId: "flight:a" as never,
          aircraftInstanceId: "aircraft:a" as never,
          status: "cancelled",
          delayMinutes: 0,
          cancellationReason: "mechanical-failure",
          revenue: 0,
          operatingCost: 0,
          maintenanceCost: 0
        }
      ],
      passengersCarried: 12,
      totals: { revenue: 500, operatingCost: 100, maintenanceCost: 25, net: 375 },
      aircraftConditionChanges: [
        {
          aircraftInstanceId: "aircraft:a" as never,
          conditionBefore: 80,
          conditionAfter: 79.5,
          change: -0.5
        }
      ],
      notableEvents: ["Flight cancelled"]
    });

    const cancelledRecord = buildOperationsReportRecord(save, cancelledOnly);
    expect(cancelledRecord.reliability).toBe(0);
    expect(cancelledRecord.flightsOperated).toBe(0);
    expect(cancelledRecord.costs).toBe(125);
    expect(cancelledRecord.profitLoss).toBe(375);
    expect(cancelledRecord.passengersCarried).toBe(12);
    expect(cancelledRecord.warnings).toEqual(["Flight cancelled"]);
    expect(cancelledRecord.aircraftConditionChanges).toEqual([
      { aircraftId: "aircraft:a", conditionBefore: 80, conditionAfter: 79.5 }
    ]);

    const emptyRecord = buildOperationsReportRecord(save, makeReport());
    expect(emptyRecord.reliability).toBe(100);
    expect(emptyRecord.id).toContain("2026-05-12");
  });

  it("appends a report once and refuses duplicate operating dates", () => {
    const save = createScheduledSave();
    const day = makeReport();

    const recorded = recordDailyOperationsReport(save, day);
    const duplicate = recordDailyOperationsReport(recorded, day);

    expect(recorded.reports).toHaveLength(1);
    expect(duplicate).toBe(recorded);
    expect(save.reports).toHaveLength(0);
  });
});
