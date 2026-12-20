import { describe, expect, it } from "vitest";

import {
  aircraftInstanceIdSchema,
  flightIdSchema,
  type FlightId
} from "@airline-career-sim/shared";

import type { DailyOperationsReport } from "./dailyReport";
import type { ScheduledFlightOutcome } from "./types";
import {
  calculateDailyReliabilityPercent,
  collectOperatingDays,
  resolveRequirementTarget,
  type OperatingDay
} from "./operatingDays";

const DAY_ONE = "2026-05-11";
const DAY_TWO = "2026-05-12";

/**
 * Builds a branded flight ID for a fixture.
 *
 * @param value - Raw flight ID string.
 * @returns Parsed flight ID.
 */
const flightId = (value: string): FlightId => flightIdSchema.parse(value);

/**
 * Builds a flight outcome fixture.
 *
 * @param id - Flight ID.
 * @param operatingDate - Operating date.
 * @param operated - Whether the flight operated.
 * @param delayMinutes - Delay minutes for an operated flight.
 * @returns Flight outcome fixture.
 */
const makeOutcome = (
  id: string,
  operatingDate: string,
  operated: boolean,
  delayMinutes = 0
): ScheduledFlightOutcome => ({
  flightId: flightId(id),
  aircraftInstanceId: aircraftInstanceIdSchema.parse("aircraft:test"),
  operatingDate,
  operated,
  delayMinutes,
  ...(operated ? {} : { cancellationReason: "mechanical-failure" as const }),
  blockTimeActuallyFlownMinutes: operated ? 60 : 0,
  readinessErrors: []
});

/**
 * Builds a daily operations report fixture with the requested flight statuses.
 *
 * @param date - Report date.
 * @param statuses - Flight IDs paired with their report status.
 * @returns Daily operations report fixture.
 */
const makeReport = (
  date: string,
  statuses: ReadonlyArray<[string, "completed" | "delayed" | "cancelled"]>
): DailyOperationsReport => ({
  date,
  flights: statuses.map(([id, status]) => ({
    flightId: flightId(id),
    aircraftInstanceId: aircraftInstanceIdSchema.parse("aircraft:test"),
    status,
    delayMinutes: status === "delayed" ? 20 : 0,
    ...(status === "cancelled" ? { cancellationReason: "mechanical-failure" as const } : {}),
    revenue: 0,
    operatingCost: 0,
    maintenanceCost: 0
  })),
  totals: { revenue: 0, operatingCost: 0, maintenanceCost: 0, net: 0 },
  aircraftConditionChanges: [],
  notableEvents: []
});

/**
 * Builds an operating day fixture with the requested counts.
 *
 * @param scheduledFlights - Number of scheduled flights.
 * @param operatedFlights - Number of operated flights.
 * @returns Operating day fixture.
 */
const makeDay = (scheduledFlights: number, operatedFlights: number): OperatingDay => ({
  date: DAY_ONE,
  scheduledFlights,
  operatedFlightIds: Array.from({ length: operatedFlights }, (_, index) =>
    flightId(`flight:${index + 1}`)
  )
});

describe("shared operating day aggregation", () => {
  it("groups flight outcomes by date and keeps only operated flight IDs", () => {
    const days = collectOperatingDays({
      flightOutcomes: [
        makeOutcome("flight:1", DAY_ONE, true),
        makeOutcome("flight:2", DAY_TWO, false),
        makeOutcome("flight:3", DAY_ONE, true, 25)
      ]
    });

    expect(days).toEqual([
      {
        date: DAY_ONE,
        scheduledFlights: 2,
        operatedFlightIds: [flightId("flight:1"), flightId("flight:3")]
      },
      { date: DAY_TWO, scheduledFlights: 1, operatedFlightIds: [] }
    ]);
  });

  it("summarizes report-only input and counts delayed flights as operated", () => {
    const days = collectOperatingDays({
      dailyReport: makeReport(DAY_ONE, [
        ["flight:1", "completed"],
        ["flight:2", "delayed"],
        ["flight:3", "cancelled"]
      ])
    });

    expect(days).toEqual([
      {
        date: DAY_ONE,
        scheduledFlights: 3,
        operatedFlightIds: [flightId("flight:1"), flightId("flight:2")]
      }
    ]);
  });

  it("keeps outcomes when both sources describe the same date and adds report-only dates", () => {
    const sameDate = collectOperatingDays({
      flightOutcomes: [makeOutcome("flight:1", DAY_ONE, true)],
      dailyReport: makeReport(DAY_ONE, [["flight:2", "cancelled"]])
    });
    const differentDates = collectOperatingDays({
      flightOutcomes: [makeOutcome("flight:1", DAY_ONE, true)],
      dailyReport: makeReport(DAY_TWO, [["flight:2", "delayed"]])
    });

    expect(sameDate).toEqual([
      {
        date: DAY_ONE,
        scheduledFlights: 1,
        operatedFlightIds: [flightId("flight:1")]
      }
    ]);
    expect(differentDates).toEqual([
      {
        date: DAY_ONE,
        scheduledFlights: 1,
        operatedFlightIds: [flightId("flight:1")]
      },
      {
        date: DAY_TWO,
        scheduledFlights: 1,
        operatedFlightIds: [flightId("flight:2")]
      }
    ]);
  });

  it("keeps a report with no flights as a day with zero scheduled flights", () => {
    const [day] = collectOperatingDays({ dailyReport: makeReport(DAY_ONE, []) });

    expect(day).toEqual({ date: DAY_ONE, scheduledFlights: 0, operatedFlightIds: [] });
    expect(day ? calculateDailyReliabilityPercent(day) : null).toBeUndefined();
  });

  it("calculates daily reliability as the floored operated percentage", () => {
    expect(calculateDailyReliabilityPercent(makeDay(5, 5))).toBe(100);
    expect(calculateDailyReliabilityPercent(makeDay(24, 19))).toBe(79);
    expect(calculateDailyReliabilityPercent(makeDay(20, 17))).toBe(85);
    expect(calculateDailyReliabilityPercent(makeDay(5, 4))).toBe(80);
    expect(calculateDailyReliabilityPercent(makeDay(3, 0))).toBe(0);
    expect(calculateDailyReliabilityPercent(makeDay(0, 0))).toBeUndefined();
  });

  it("resolves explicit requirement targets and defaults missing ones to one", () => {
    expect(resolveRequirementTarget(undefined)).toBe(1);
    expect(resolveRequirementTarget(0)).toBe(0);
    expect(resolveRequirementTarget(3)).toBe(3);
  });
});
