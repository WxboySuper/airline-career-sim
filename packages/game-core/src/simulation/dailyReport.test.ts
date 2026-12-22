import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, UserId } from "@airline-career-sim/shared";

import {
  applyAircraftUsageOutcomes,
  applyFlightFinancialOutcomes,
  buildDailyOperationsReport,
  runActOneOpeningCoreLoop
} from "../index";
import type { ScheduledFlightOutcome } from "./types";

const createSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:daily-report-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kccy" as AirportId,
    createdAt: "2026-05-11T08:00:00.000Z",
    currentGameTime: "2026-05-11T08:00:00.000Z",
    destinationAirportId: "airport:kmcw" as AirportId,
    firstDepartureTimeLocal: "08:00",
    turnTimeMinutes: 30
  });
  if (!opening.ok) throw new Error("Could not create scheduled test save.");
  return opening.value.finalSave;
};

const makeOutcome = (
  save: SaveGame,
  options: { operated: boolean; delayMinutes?: number }
): ScheduledFlightOutcome => {
  const flight = save.schedules[0]?.flights[0];
  if (!flight) throw new Error("Scheduled test flight is missing.");
  return {
    flightId: flight.id,
    aircraftInstanceId: flight.aircraftInstanceId,
    operatingDate: "2026-05-11",
    operated: options.operated,
    delayMinutes: options.delayMinutes ?? 0,
    ...(options.operated ? {} : { cancellationReason: "mechanical-failure" as const }),
    blockTimeActuallyFlownMinutes: options.operated ? flight.blockTimeMinutes : 0,
    readinessErrors: []
  };
};

const buildReport = (save: SaveGame, outcomes: readonly ScheduledFlightOutcome[]) => {
  const financialResult = applyFlightFinancialOutcomes(save, outcomes);
  const wearResult = applyAircraftUsageOutcomes(financialResult, outcomes);
  return buildDailyOperationsReport({
    date: "2026-05-11",
    flightOutcomes: outcomes,
    saveBefore: save,
    financialResult,
    wearResult
  });
};

describe("buildDailyOperationsReport", () => {
  it("reports cancellations with their reason and no revenue or costs", () => {
    const save = createSave();
    const report = buildReport(save, [makeOutcome(save, { operated: false })]);

    expect(report.flights[0]).toMatchObject({
      status: "cancelled",
      cancellationReason: "mechanical-failure",
      revenue: 0,
      operatingCost: 0,
      maintenanceCost: 0
    });
    expect(report.notableEvents[0]).toContain("mechanical-failure");
    expect(report.totals.net).toBe(0);
  });

  it("reports delayed flights and totals equal the sum of all flight lines", () => {
    const save = createSave();
    const operated = makeOutcome(save, { operated: true, delayMinutes: 20 });
    const cancelled = makeOutcome(save, { operated: false });
    const report = buildReport(save, [operated, cancelled]);
    const sum = (key: "revenue" | "operatingCost" | "maintenanceCost") =>
      report.flights.reduce((total, line) => total + line[key], 0);

    expect(report.flights[0]?.status).toBe("delayed");
    expect(report.totals.revenue).toBe(sum("revenue"));
    expect(report.totals.operatingCost).toBe(sum("operatingCost"));
    expect(report.totals.maintenanceCost).toBe(sum("maintenanceCost"));
    expect(report.totals.net).toBe(sum("revenue") - sum("operatingCost") - sum("maintenanceCost"));
  });

  it("reports aircraft condition changes produced by wear", () => {
    const save = createSave();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Test aircraft is missing.");
    const report = buildReport(save, [makeOutcome(save, { operated: true })]);

    expect(report.aircraftConditionChanges).toContainEqual({
      aircraftInstanceId: aircraft.id,
      conditionBefore: aircraft.condition,
      conditionAfter: expect.any(Number),
      change: expect.any(Number)
    });
    expect(report.aircraftConditionChanges[0]?.change).toBeLessThan(0);
  });

  it("matches tagged finance transactions to flights when transaction order differs", () => {
    const save = createSave();
    const first = makeOutcome(save, { operated: true });
    const second = { ...first, flightId: `${first.flightId}:second` as typeof first.flightId };
    const financialResult = applyFlightFinancialOutcomes(save, [first]);
    const generated = financialResult.financeState.transactionHistory.slice(
      save.financeState.transactionHistory.length
    );
    const [firstRevenue, firstFuel, firstMaintenance] = generated;
    if (!firstRevenue || !firstFuel || !firstMaintenance)
      throw new Error("Flight transactions are missing.");
    const secondTransactions = [
      { ...firstRevenue, id: "passenger-revenue:second", amount: 900, flightId: second.flightId },
      { ...firstFuel, id: "fuel:second", amount: -200, flightId: second.flightId },
      { ...firstMaintenance, id: "maintenance:second", amount: -30, flightId: second.flightId }
    ];
    const report = buildDailyOperationsReport({
      date: "2026-05-11",
      flightOutcomes: [first, second],
      saveBefore: save,
      financialResult: {
        ...financialResult,
        financeState: {
          ...financialResult.financeState,
          transactionHistory: [
            ...save.financeState.transactionHistory,
            ...secondTransactions,
            { ...firstRevenue, flightId: first.flightId },
            { ...firstFuel, flightId: first.flightId },
            { ...firstMaintenance, flightId: first.flightId }
          ]
        }
      },
      wearResult: financialResult
    });

    expect(report.flights[0]).toMatchObject({
      revenue: firstRevenue.amount,
      operatingCost: Math.abs(firstFuel.amount),
      maintenanceCost: Math.abs(firstMaintenance.amount)
    });
    expect(report.flights[1]).toMatchObject({
      revenue: 900,
      operatingCost: 200,
      maintenanceCost: 30
    });
  });

  it("returns zero totals and no events or condition changes for an empty day", () => {
    const save = createSave();
    const report = buildReport(save, []);

    expect(report).toEqual({
      date: "2026-05-11",
      flights: [],
      totals: { revenue: 0, operatingCost: 0, maintenanceCost: 0, net: 0 },
      passengersCarried: 0,
      aircraftConditionChanges: [],
      notableEvents: []
    });
  });
});
