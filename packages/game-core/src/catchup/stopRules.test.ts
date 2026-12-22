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
import { runOperatingDay } from "../simulation/operatingDay";
import { createSeededRandomSource } from "../simulation/random";
import { CATCH_UP_CRITICAL_CONDITION, evaluateCatchUpStop } from "./stop";
import { runOperationsCatchUp } from "./run";
import type { CatchUpResult } from "./types";

const createdAt = "2026-05-11T08:00:00.000Z";
const firstOperatingDate = "2026-05-11";
const secondOperatingDate = "2026-05-12";
const seed = 20260511;

const standardPace: SimulationPace = {
  id: "standard",
  displayName: "Standard",
  realMinutesPerGameDay: 60,
  catchUpEnabled: true,
  catchUpCapGameDays: 7
};

const createOperatingSave = (pace: SimulationPace = standardPace): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:catchup-stop-test" as UserId,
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
  if (!opening.ok) throw new Error("Could not create catch-up stop test save.");
  const save = opening.value.finalSave;
  return {
    ...save,
    lastSimulatedAt: createdAt,
    simulationPace: pace,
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

const withCash = (save: SaveGame, currentCash: number): SaveGame => ({
  ...save,
  financeState: { ...save.financeState, currentCash }
});

const cancelledLine = (
  save: SaveGame,
  cancellationReason: NonNullable<DailyFlightReportLine["cancellationReason"]>
): DailyFlightReportLine => ({
  flightId: "flight:stop-test" as FlightId,
  aircraftInstanceId: save.aircraft[0]?.id as AircraftInstanceId,
  status: "cancelled",
  delayMinutes: 0,
  cancellationReason,
  revenue: 0,
  operatingCost: 0,
  maintenanceCost: 0
});

const dayReport = (date: string, flights: DailyFlightReportLine[] = []): DailyOperationsReport => ({
  date,
  flights,
  totals: { revenue: 0, operatingCost: 0, maintenanceCost: 0, net: 0 },
  aircraftConditionChanges: [],
  notableEvents: []
});

describe("evaluateCatchUpStop", () => {
  it("lets a healthy airline with a clear day keep running", () => {
    const save = createOperatingSave();
    expect(evaluateCatchUpStop(save, dayReport(firstOperatingDate))).toBeNull();
  });

  it("stops once cash reaches the emergency line, and not while cash is still above it", () => {
    const save = createOperatingSave();
    const report = dayReport(firstOperatingDate);

    expect(evaluateCatchUpStop(withCash(save, 0), report)).toBe("cash-below-emergency-threshold");
    expect(evaluateCatchUpStop(withCash(save, 1), report)).toBeNull();
  });

  it("stops when an aircraft is grounded, but not when it is only in maintenance", () => {
    const save = createOperatingSave();
    const report = dayReport(firstOperatingDate);

    expect(evaluateCatchUpStop(withAircraft(save, { maintenanceStatus: "grounded" }), report)).toBe(
      "aircraft-grounded"
    );
    expect(
      evaluateCatchUpStop(withAircraft(save, { maintenanceStatus: "maintenance-due" }), report)
    ).toBeNull();
  });

  it("stops when the day cancelled a flight because its aircraft was unavailable", () => {
    const save = createOperatingSave();
    const report = dayReport(firstOperatingDate, [cancelledLine(save, "aircraft-unavailable")]);

    expect(evaluateCatchUpStop(save, report)).toBe("maintenance-blocks-service");
  });

  it("stops when the day cancelled a flight because operations were not ready", () => {
    const save = createOperatingSave();
    const report = dayReport(firstOperatingDate, [cancelledLine(save, "operations-not-ready")]);

    expect(evaluateCatchUpStop(save, report)).toBe("schedule-invalid");
  });

  it("stops at the critical condition line, and not one point above it", () => {
    const save = createOperatingSave();
    const report = dayReport(firstOperatingDate);

    expect(
      evaluateCatchUpStop(withAircraft(save, { condition: CATCH_UP_CRITICAL_CONDITION }), report)
    ).toBe("aircraft-condition-critical");
    expect(
      evaluateCatchUpStop(
        withAircraft(save, { condition: CATCH_UP_CRITICAL_CONDITION + 1 }),
        report
      )
    ).toBeNull();
  });

  it("reports the most severe problem when several rules fire on the same day", () => {
    const save = createOperatingSave();
    const report = dayReport(firstOperatingDate, [cancelledLine(save, "operations-not-ready")]);
    const troubled = withCash(
      withAircraft(save, { maintenanceStatus: "grounded", condition: 5 }),
      -100
    );

    expect(evaluateCatchUpStop(troubled, report)).toBe("cash-below-emergency-threshold");
  });
});

describe("runOperationsCatchUp stop rules", () => {
  it("runs every converted day and reports no stop when no rule fires", () => {
    const save = createOperatingSave();
    const catchUp = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed }));

    expect(catchUp.daysSimulated).toBe(3);
    expect(catchUp.reports).toHaveLength(3);
    expect(catchUp.stoppedEarly).toBe(false);
    expect(catchUp.stopReason).toBeNull();
    expect(catchUp.stoppedOnDate).toBeNull();
  });

  it("stops on the first day cash is at the emergency line and leaves that day applied", () => {
    const save = withCash(createOperatingSave(), -1_000_000);
    const now = plusHours(createdAt, 3);
    const catchUp = unwrap(runOperationsCatchUp({ save, now, seed }));

    expect(catchUp.stopReason).toBe("cash-below-emergency-threshold");
    expect(catchUp.stoppedEarly).toBe(true);
    expect(catchUp.stoppedOnDate).toBe(firstOperatingDate);
    expect(catchUp.daysSimulated).toBe(1);
    expect(catchUp.reports).toHaveLength(1);
    expect(catchUp.save.currentGameTime).toBe(plusHours(createdAt, 24));
  });

  it("stops on the first day the aircraft is grounded", () => {
    const save = withAircraft(createOperatingSave(), { maintenanceStatus: "grounded" });
    const catchUp = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 3), seed }));

    expect(catchUp.stopReason).toBe("aircraft-grounded");
    expect(catchUp.daysSimulated).toBe(1);
    expect(catchUp.stoppedOnDate).toBe(firstOperatingDate);
  });

  it("stops when wear pushes condition to the critical line during a later day", () => {
    const base = createOperatingSave();
    const probe = runOperatingDay(base, firstOperatingDate, createSeededRandomSource(seed));
    if (!probe.ok) throw new Error("Probe day failed.");
    const startingCondition = base.aircraft[0]?.condition ?? 0;
    const dropPerDay = startingCondition - (probe.save.aircraft[0]?.condition ?? startingCondition);
    expect(dropPerDay).toBeGreaterThan(0);

    const startCondition = CATCH_UP_CRITICAL_CONDITION + dropPerDay * 1.5;
    const save = withAircraft(base, { condition: startCondition });
    const catchUp = unwrap(runOperationsCatchUp({ save, now: plusHours(createdAt, 5), seed }));

    expect(catchUp.stopReason).toBe("aircraft-condition-critical");
    expect(catchUp.stoppedOnDate).toBe(secondOperatingDate);
    expect(catchUp.daysSimulated).toBe(2);
    expect(catchUp.reports[0]?.aircraftConditionChanges[0]?.conditionAfter).toBeGreaterThan(
      CATCH_UP_CRITICAL_CONDITION
    );
  });

  it("stops at the pace cap on the last allowed day and leaves earlier days applied", () => {
    const save = createOperatingSave({ ...standardPace, catchUpCapGameDays: 2 });
    const now = plusHours(createdAt, 10);
    const catchUp = unwrap(runOperationsCatchUp({ save, now, seed }));

    expect(catchUp.stopReason).toBe("catch-up-cap-reached");
    expect(catchUp.stoppedEarly).toBe(true);
    expect(catchUp.stoppedOnDate).toBe(secondOperatingDate);
    expect(catchUp.daysSimulated).toBe(2);
    expect(catchUp.save.currentGameTime).toBe(plusHours(createdAt, 48));
    expect(catchUp.nextLastSimulatedAt).toBe(now);
  });

  it("forfeits the real time left after a blocking stop, so blocked days are not replayed", () => {
    const save = withCash(createOperatingSave(), -1_000_000);
    const now = plusHours(createdAt, 5);
    const catchUp = unwrap(runOperationsCatchUp({ save, now, seed }));

    expect(catchUp.nextLastSimulatedAt).toBe(now);
    expect(catchUp.save.lastSimulatedAt).toBe(now);
  });
});
