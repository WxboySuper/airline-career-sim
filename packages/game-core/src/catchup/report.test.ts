import { describe, expect, it } from "vitest";

import type {
  AircraftInstanceId,
  AirportId,
  FlightId,
  SaveGame,
  SimulationPace,
  UserId
} from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop } from "../index";
import type { DailyFlightReportLine, DailyOperationsReport } from "../simulation/dailyReport";
import { MAX_CATCH_UP_NOTABLE_EVENTS, buildCatchUpReport } from "./report";
import { runOperationsCatchUp, type OperationsCatchUpValue } from "./run";
import type { CatchUpStopReason } from "./stop";
import type { CatchUpResult } from "./types";

const createdAt = "2026-05-11T08:00:00.000Z";
const seed = 20260511;

const standardPace: SimulationPace = {
  id: "standard",
  displayName: "Standard",
  realMinutesPerGameDay: 60,
  catchUpEnabled: true,
  catchUpCapGameDays: 7
};

const createOperatingSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:catchup-report-test" as UserId,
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
  if (!opening.ok) throw new Error("Could not create catch-up report test save.");
  const save = opening.value.finalSave;
  return {
    ...save,
    lastSimulatedAt: createdAt,
    simulationPace: standardPace,
    simulationConfig: { ...save.simulationConfig, paused: false },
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

const withAircraft = (save: SaveGame, change: Partial<SaveGame["aircraft"][number]>): SaveGame => ({
  ...save,
  aircraft: save.aircraft.map((aircraft) => ({ ...aircraft, ...change }))
});

const flightLine = (
  status: DailyFlightReportLine["status"],
  index: number
): DailyFlightReportLine => ({
  flightId: `flight:report-test-${index}` as FlightId,
  aircraftInstanceId: "aircraft:report-test" as AircraftInstanceId,
  status,
  delayMinutes: status === "delayed" ? 15 : 0,
  ...(status === "cancelled" ? { cancellationReason: "mechanical-failure" as const } : {}),
  revenue: status === "cancelled" ? 0 : 100,
  operatingCost: status === "cancelled" ? 0 : 40,
  maintenanceCost: status === "cancelled" ? 0 : 10
});

const dayReport = (
  date: string,
  flights: DailyFlightReportLine[] = [],
  notableEvents: string[] = []
): DailyOperationsReport => {
  const revenue = flights.reduce((sum, flight) => sum + flight.revenue, 0);
  const operatingCost = flights.reduce((sum, flight) => sum + flight.operatingCost, 0);
  const maintenanceCost = flights.reduce((sum, flight) => sum + flight.maintenanceCost, 0);
  return {
    date,
    flights,
    totals: {
      revenue,
      operatingCost,
      maintenanceCost,
      net: revenue - operatingCost - maintenanceCost
    },
    aircraftConditionChanges: [],
    notableEvents
  };
};

const syntheticResult = (
  save: SaveGame,
  reports: DailyOperationsReport[],
  stop: Partial<Pick<OperationsCatchUpValue, "stoppedEarly" | "stopReason" | "stoppedOnDate">> = {}
): OperationsCatchUpValue => ({
  save,
  daysSimulated: reports.length,
  reports,
  nextLastSimulatedAt: createdAt,
  stoppedEarly: stop.stoppedEarly ?? false,
  stopReason: stop.stopReason ?? null,
  stoppedOnDate: stop.stoppedOnDate ?? null
});

describe("buildCatchUpReport with a real catch-up run", () => {
  it("makes the run totals equal the sum of the daily reports", () => {
    const save = createOperatingSave();
    const result = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed }));
    const report = buildCatchUpReport({ saveBefore: save, result });

    const sum = (pick: (day: DailyOperationsReport) => number) =>
      result.reports.reduce((total, day) => total + pick(day), 0);
    expect(report.daysSimulated).toBe(result.reports.length);
    expect(report.totals.revenue).toBe(sum((day) => day.totals.revenue));
    expect(report.totals.operatingCost).toBe(sum((day) => day.totals.operatingCost));
    expect(report.totals.maintenanceCost).toBe(sum((day) => day.totals.maintenanceCost));
    expect(report.totals.costs).toBe(report.totals.operatingCost + report.totals.maintenanceCost);
    expect(report.totals.net).toBe(report.totals.revenue - report.totals.costs);
    expect(report.flights.scheduled).toBe(sum((day) => day.flights.length));
  });

  it("covers the first and last operating dates of the run", () => {
    const save = createOperatingSave();
    const result = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed }));
    const report = buildCatchUpReport({ saveBefore: save, result });

    expect(report.period.startDate).toBe(result.reports[0]?.date);
    expect(report.period.endDate).toBe(result.reports[result.reports.length - 1]?.date);
  });

  it("has no stop explanation when the run uses all of its time", () => {
    const save = createOperatingSave();
    const result = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed }));
    const report = buildCatchUpReport({ saveBefore: save, result });

    expect(result.stoppedEarly).toBe(false);
    expect(report.stop).toBeNull();
  });

  it("explains the stop when a blocking rule ends the run", () => {
    const save = withAircraft(createOperatingSave(), { condition: 20 });
    const result = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed }));
    const report = buildCatchUpReport({ saveBefore: save, result });

    expect(result.stoppedEarly).toBe(true);
    expect(report.stop?.reason).toBe(result.stopReason);
    expect(report.stop?.stoppedOnDate).toBe(result.stoppedOnDate);
    expect(report.stop?.stoppedOnDate).toBe(report.period.endDate);
    expect(report.stop?.message).toEqual(expect.any(String));
    expect(report.stop?.message).not.toBe("");
  });

  it("reports the aircraft condition change from before the first day to after the last day", () => {
    const save = createOperatingSave();
    const result = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed }));
    const report = buildCatchUpReport({ saveBefore: save, result });

    expect(report.aircraftConditionChanges.length).toBeGreaterThan(0);
    for (const change of report.aircraftConditionChanges) {
      const before = save.aircraft.find((aircraft) => aircraft.id === change.aircraftInstanceId);
      const after = result.save.aircraft.find(
        (aircraft) => aircraft.id === change.aircraftInstanceId
      );
      expect(change.conditionBefore).toBe(before?.condition);
      expect(change.conditionAfter).toBe(after?.condition);
      expect(change.change).toBe(change.conditionAfter - change.conditionBefore);
    }
  });
});

describe("buildCatchUpReport aggregation rules", () => {
  it("counts operated, delayed and cancelled flights and the on-time rate", () => {
    const save = createOperatingSave();
    const reports = [
      dayReport("2026-05-11", [flightLine("completed", 1), flightLine("delayed", 2)]),
      dayReport("2026-05-12", [flightLine("completed", 3), flightLine("cancelled", 4)])
    ];
    const report = buildCatchUpReport({
      saveBefore: save,
      result: syntheticResult(save, reports)
    });

    expect(report.flights).toEqual({
      scheduled: 4,
      operated: 3,
      delayed: 1,
      cancelled: 1,
      onTimeRate: 0.5
    });
  });

  it("keeps the first notable events and drops the rest", () => {
    const save = createOperatingSave();
    const events = Array.from({ length: 6 }, (_, index) => `Event ${index}`);
    const reports = [dayReport("2026-05-11", [], events), dayReport("2026-05-12", [], events)];
    const report = buildCatchUpReport({
      saveBefore: save,
      result: syntheticResult(save, reports)
    });

    expect(report.notableEvents).toHaveLength(MAX_CATCH_UP_NOTABLE_EVENTS);
    expect(report.notableEvents[0]).toBe("Event 0");
  });

  it("handles a zero-day run with empty totals, no period and no stop", () => {
    const save = createOperatingSave();
    const report = buildCatchUpReport({
      saveBefore: save,
      result: syntheticResult(save, [])
    });

    expect(report.daysSimulated).toBe(0);
    expect(report.period).toEqual({ startDate: null, endDate: null });
    expect(report.totals).toEqual({
      revenue: 0,
      operatingCost: 0,
      maintenanceCost: 0,
      costs: 0,
      net: 0
    });
    expect(report.flights.onTimeRate).toBeNull();
    expect(report.aircraftConditionChanges).toEqual([]);
    expect(report.notableEvents).toEqual([]);
    expect(report.stop).toBeNull();
  });

  it("reports each aircraft whose condition moved, using before and after saves", () => {
    const before = withAircraft(createOperatingSave(), { condition: 80 });
    const after = withAircraft(before, { condition: 70 });
    const report = buildCatchUpReport({
      saveBefore: before,
      result: syntheticResult(after, [dayReport("2026-05-11")])
    });

    expect(report.aircraftConditionChanges).toHaveLength(before.aircraft.length);
    for (const change of report.aircraftConditionChanges) {
      expect(change).toMatchObject({ conditionBefore: 80, conditionAfter: 70, change: -10 });
    }
  });
});

describe("catch-up stop explanations", () => {
  const stopReasons: CatchUpStopReason[] = [
    "cash-below-emergency-threshold",
    "aircraft-grounded",
    "maintenance-blocks-service",
    "schedule-invalid",
    "aircraft-condition-critical",
    "catch-up-cap-reached"
  ];

  it("gives every stop reason its own plain-language message", () => {
    const save = createOperatingSave();
    const messages = stopReasons.map((stopReason) => {
      const report = buildCatchUpReport({
        saveBefore: save,
        result: syntheticResult(save, [dayReport("2026-05-11")], {
          stoppedEarly: true,
          stopReason,
          stoppedOnDate: "2026-05-11"
        })
      });
      expect(report.stop?.reason).toBe(stopReason);
      return report.stop?.message ?? "";
    });

    expect(messages.every((message) => message.length > 0)).toBe(true);
    expect(new Set(messages).size).toBe(stopReasons.length);
  });

  it("has a stop explanation exactly when the run stopped early", () => {
    const save = createOperatingSave();
    const reports = [dayReport("2026-05-11")];
    const clear = buildCatchUpReport({ saveBefore: save, result: syntheticResult(save, reports) });
    const stopped = buildCatchUpReport({
      saveBefore: save,
      result: syntheticResult(save, reports, {
        stoppedEarly: true,
        stopReason: "aircraft-grounded",
        stoppedOnDate: "2026-05-11"
      })
    });

    expect(clear.stop).toBeNull();
    expect(stopped.stop).not.toBeNull();
  });
});
