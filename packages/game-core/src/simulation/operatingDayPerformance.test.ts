import { performance } from "node:perf_hooks";

import { describe, expect, it } from "vitest";

import type {
  AircraftInstanceId,
  AirportId,
  FlightId,
  RouteId,
  SaveGame,
  ScheduleId,
  UserId
} from "@airline-career-sim/shared";

import { runActOneOpeningCoreLoop } from "../index";
import {
  buildDailyOperationsReport,
  buildDailyOperationsReportWithIndex,
  type DailyFlightReportLine,
  type DailyOperationsReport
} from "./dailyReport";
import { simulateScheduledFlightOutcomesForDay } from "./flightOutcomes";
import { buildOperatingDayLookupIndex } from "./lookupIndex";
import { runOperatingDay } from "./operatingDay";
import { createSeededRandomSource } from "./random";
import { applyFlightFinancialOutcomes, applyFlightFinancialOutcomesWithIndex } from "./revenue";
import type { ScheduledFlightOutcome } from "./types";
import { applyAircraftUsageOutcomes } from "./wear";

const CREATED_AT = "2026-05-11T08:00:00.000Z";
const OPERATING_DATE = "2026-05-11";
const DISTANCE_PER_FARE_UNIT_NM = 100;
const OPERATING_COST_PER_BLOCK_HOUR = 350;
const MAINTENANCE_COST_PER_BLOCK_HOUR = 90;

const createBaseOpeningSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:operating-day-perf-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kccy" as AirportId,
    createdAt: CREATED_AT,
    currentGameTime: CREATED_AT,
    destinationAirportId: "airport:kmcw" as AirportId,
    firstDepartureTimeLocal: "08:00",
    turnTimeMinutes: 30
  });
  if (!opening.ok) throw new Error("Could not create opening test save.");
  return opening.value.finalSave;
};

const buildSyntheticFleetSave = (aircraftCount: number, flightsPerAircraft: number): SaveGame => {
  const base = createBaseOpeningSave();
  const templateAircraft = base.aircraft[0];
  const templateRoute = base.routes[0];
  const templateSchedule = base.schedules[0];
  if (!templateAircraft || !templateRoute || !templateSchedule) {
    throw new Error("Base save is missing starter aircraft, route, or schedule.");
  }
  const templateFlights = templateSchedule.flights;
  if (templateFlights.length === 0) {
    throw new Error("Base save schedule is missing template flights.");
  }

  const aircraft: SaveGame["aircraft"] = [];
  const routes: SaveGame["routes"] = [];
  const schedules: SaveGame["schedules"] = [];

  for (let i = 0; i < aircraftCount; i += 1) {
    const aircraftId = `aircraft:perf-${i}` as AircraftInstanceId;
    const routeId = `route:perf-${i}` as RouteId;
    const scheduleId = `schedule:perf-${i}` as ScheduleId;

    routes.push({
      ...templateRoute,
      id: routeId
    });
    aircraft.push({
      ...templateAircraft,
      id: aircraftId,
      registration: `N${String(20000 + i)}`,
      assignedScheduleId: scheduleId,
      condition: 85 + (i % 15)
    });

    const flights: SaveGame["schedules"][number]["flights"] = [];
    for (let j = 0; j < flightsPerAircraft; j += 1) {
      const sourceFlight = templateFlights[j % templateFlights.length];
      if (!sourceFlight) throw new Error("Missing template flight.");
      flights.push({
        ...sourceFlight,
        id: `flight:perf-${i}-${j}` as FlightId,
        flightNumber: `NTH${i * 10 + j}`,
        routeId,
        aircraftInstanceId: aircraftId,
        status: "active",
        daysOfOperation: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
      });
    }

    schedules.push({
      ...templateSchedule,
      id: scheduleId,
      aircraftInstanceId: aircraftId,
      status: "active",
      flights
    });
  }

  return {
    ...base,
    aircraft,
    routes,
    schedules
  };
};

/**
 * Unindexed linear-scan reference matching the pre-index implementation of revenue and daily report
 * stages, used to verify behavioral equivalence and benchmark speedup.
 */
const runUnindexedFinancialAndReportBaseline = (
  save: SaveGame,
  outcomes: readonly ScheduledFlightOutcome[],
  operatingDate: string
): { save: SaveGame; report: DailyOperationsReport } => {
  const transactions = outcomes.flatMap((outcome) => {
    if (!outcome.operated) return [];
    const flight = save.schedules
      .flatMap((schedule) => schedule.flights)
      .find((candidate) => candidate.id === outcome.flightId);
    const route = save.routes.find((item) => item.id === flight?.routeId);
    const aircraft = save.aircraft.find((item) => item.id === outcome.aircraftInstanceId);
    const aircraftType = aircraft
      ? save.aircraftTypes.find((item) => item.id === aircraft.aircraftTypeId)
      : undefined;
    if (!flight || !route || !aircraft || !aircraftType) return [];

    const blockHours = outcome.blockTimeActuallyFlownMinutes / 60;
    const passengers = Math.min(
      aircraftType.capacity,
      Math.floor((aircraftType.capacity * route.marketPlaceholder.localPassengerInterest) / 100)
    );
    const revenue = Math.round(
      (passengers * route.fare * route.distanceNm) / DISTANCE_PER_FARE_UNIT_NM
    );
    const operatingCost = Math.round(
      blockHours * OPERATING_COST_PER_BLOCK_HOUR * (aircraftType.operatingCostRating / 100)
    );
    const maintenanceCost = Math.round(
      blockHours * MAINTENANCE_COST_PER_BLOCK_HOUR * (aircraftType.maintenanceCostRating / 100)
    );
    const transactionKey = `${outcome.operatingDate}-${outcome.flightId}`;

    return [
      {
        id: `passenger-revenue:${transactionKey}`,
        occurredAt: `${outcome.operatingDate}T00:00:00.000Z`,
        amount: revenue,
        category: "passenger-revenue" as const,
        memo: `Passenger revenue for ${outcome.flightId}`,
        relatedAircraftId: aircraft.id,
        relatedRouteId: route.id,
        flightId: outcome.flightId
      },
      {
        id: `fuel:${transactionKey}`,
        occurredAt: `${outcome.operatingDate}T00:00:00.000Z`,
        amount: -operatingCost,
        category: "fuel" as const,
        memo: `Operating cost for ${outcome.flightId}`,
        relatedAircraftId: aircraft.id,
        relatedRouteId: route.id,
        flightId: outcome.flightId
      },
      {
        id: `maintenance:${transactionKey}`,
        occurredAt: `${outcome.operatingDate}T00:00:00.000Z`,
        amount: -maintenanceCost,
        category: "maintenance" as const,
        memo: `Maintenance cost for ${outcome.flightId}`,
        relatedAircraftId: aircraft.id,
        relatedRouteId: route.id,
        flightId: outcome.flightId
      }
    ];
  });

  const financialResult =
    transactions.length === 0
      ? save
      : (() => {
          const netCashChange = transactions.reduce((sum, tx) => sum + tx.amount, 0);
          const currentCash = save.financeState.currentCash + netCashChange;
          return {
            ...save,
            airline: { ...save.airline, cash: currentCash },
            financeState: {
              ...save.financeState,
              currentCash,
              transactionHistory: [...save.financeState.transactionHistory, ...transactions]
            }
          };
        })();

  const wearResult = applyAircraftUsageOutcomes(financialResult, outcomes);
  const newTransactions = financialResult.financeState.transactionHistory.slice(
    save.financeState.transactionHistory.length
  );
  const flights = outcomes.map((outcome): DailyFlightReportLine => {
    const flightTransactions = outcome.operated
      ? newTransactions.filter((tx) => tx.flightId === outcome.flightId)
      : [];
    const revenue =
      flightTransactions.find((item) => item.category === "passenger-revenue")?.amount ?? 0;
    const operatingCost = Math.abs(
      flightTransactions.find((item) => item.category === "fuel")?.amount ?? 0
    );
    const maintenanceCost = Math.abs(
      flightTransactions.find((item) => item.category === "maintenance")?.amount ?? 0
    );
    return {
      flightId: outcome.flightId,
      aircraftInstanceId: outcome.aircraftInstanceId,
      status: !outcome.operated ? "cancelled" : outcome.delayMinutes > 0 ? "delayed" : "completed",
      delayMinutes: outcome.delayMinutes,
      ...(outcome.cancellationReason ? { cancellationReason: outcome.cancellationReason } : {}),
      revenue,
      operatingCost,
      maintenanceCost
    };
  });

  const totals = flights.reduce(
    (sum, flight) => ({
      revenue: sum.revenue + flight.revenue,
      operatingCost: sum.operatingCost + flight.operatingCost,
      maintenanceCost: sum.maintenanceCost + flight.maintenanceCost
    }),
    { revenue: 0, operatingCost: 0, maintenanceCost: 0 }
  );
  const aircraftConditionChanges = wearResult.aircraft.flatMap((after) => {
    const before = save.aircraft.find((aircraft) => aircraft.id === after.id);
    if (!before || before.condition === after.condition) return [];
    return [
      {
        aircraftInstanceId: after.id,
        conditionBefore: before.condition,
        conditionAfter: after.condition,
        change: after.condition - before.condition
      }
    ];
  });
  const notableEvents = flights.flatMap((flight) => {
    if (flight.status === "cancelled") {
      return [
        `Flight ${flight.flightId} was cancelled: ${flight.cancellationReason ?? "unknown reason"}.`
      ];
    }
    if (flight.status === "delayed") {
      return [`Flight ${flight.flightId} was delayed ${flight.delayMinutes} minutes.`];
    }
    return [];
  });

  const passengersCarried = outcomes.reduce((sum, outcome) => {
    if (!outcome.operated) return sum;
    const flight = save.schedules
      .flatMap((schedule) => schedule.flights)
      .find((candidate) => candidate.id === outcome.flightId);
    const route = save.routes.find((item) => item.id === flight?.routeId);
    const aircraft = save.aircraft.find((item) => item.id === outcome.aircraftInstanceId);
    const aircraftType = aircraft
      ? save.aircraftTypes.find((item) => item.id === aircraft.aircraftTypeId)
      : undefined;
    if (!flight || !route || !aircraft || !aircraftType) return sum;
    return (
      sum +
      Math.min(
        aircraftType.capacity,
        Math.floor((aircraftType.capacity * route.marketPlaceholder.localPassengerInterest) / 100)
      )
    );
  }, 0);

  return {
    save: wearResult,
    report: {
      date: operatingDate,
      flights,
      totals: { ...totals, net: totals.revenue - totals.operatingCost - totals.maintenanceCost },
      passengersCarried,
      aircraftConditionChanges,
      notableEvents: notableEvents.slice(0, 5)
    }
  };
};

const countArrayReads = <T>(items: readonly T[], counter: { reads: number }): T[] =>
  new Proxy(items as T[], {
    get(target, prop, receiver) {
      if (typeof prop === "string" && /^\d+$/.test(prop)) {
        counter.reads += 1;
      }
      return Reflect.get(target, prop, receiver);
    }
  });

describe("operating-day lookup index performance and equivalence", () => {
  it("produces identical saves, reports, and transactions across runOperatingDay, standalone stages, and unindexed baseline", () => {
    const save = buildSyntheticFleetSave(100, 4);

    const indexedDay = runOperatingDay(save, OPERATING_DATE, createSeededRandomSource(42));
    if (!indexedDay.ok) throw new Error(`Unexpected failure: ${indexedDay.message}`);

    const standaloneSimulation = simulateScheduledFlightOutcomesForDay({
      save,
      operatingDate: OPERATING_DATE,
      randomSource: createSeededRandomSource(42)
    });
    const standaloneFinancial = applyFlightFinancialOutcomes(save, standaloneSimulation.outcomes);
    const standaloneWear = applyAircraftUsageOutcomes(
      standaloneFinancial,
      standaloneSimulation.outcomes
    );
    const standaloneReport = buildDailyOperationsReport({
      date: OPERATING_DATE,
      flightOutcomes: standaloneSimulation.outcomes,
      saveBefore: save,
      financialResult: standaloneFinancial,
      wearResult: standaloneWear
    });

    const baseline = runUnindexedFinancialAndReportBaseline(
      save,
      standaloneSimulation.outcomes,
      OPERATING_DATE
    );

    expect(indexedDay.save).toEqual(standaloneWear);
    expect(indexedDay.report).toEqual(standaloneReport);
    expect(indexedDay.save).toEqual(baseline.save);
    expect(indexedDay.report).toEqual(baseline.report);
    expect(indexedDay.report.flights).toHaveLength(400);
  });

  it("scales element reads linearly across index construction, revenue, and daily reporting", () => {
    const measureWork = (aircraftCount: number, flightsPerAircraft: number): number => {
      const baseSave = buildSyntheticFleetSave(aircraftCount, flightsPerAircraft);
      const simulation = simulateScheduledFlightOutcomesForDay({
        save: baseSave,
        operatingDate: OPERATING_DATE,
        randomSource: () => 0.999999
      });
      const counter = { reads: 0 };
      const instrumentedSave: SaveGame = {
        ...baseSave,
        aircraft: countArrayReads(baseSave.aircraft, counter),
        routes: countArrayReads(baseSave.routes, counter),
        aircraftTypes: countArrayReads(baseSave.aircraftTypes, counter),
        schedules: countArrayReads(
          baseSave.schedules.map((schedule) => ({
            ...schedule,
            flights: countArrayReads(schedule.flights, counter)
          })),
          counter
        )
      };

      const lookup = buildOperatingDayLookupIndex(instrumentedSave);
      const financialResult = applyFlightFinancialOutcomesWithIndex(
        instrumentedSave,
        simulation.outcomes,
        lookup
      );
      const wearResult = applyAircraftUsageOutcomes(financialResult, simulation.outcomes);
      const instrumentedFinancial: SaveGame = {
        ...financialResult,
        financeState: {
          ...financialResult.financeState,
          transactionHistory: countArrayReads(
            financialResult.financeState.transactionHistory,
            counter
          )
        }
      };
      buildDailyOperationsReportWithIndex(
        {
          date: OPERATING_DATE,
          flightOutcomes: simulation.outcomes,
          saveBefore: instrumentedSave,
          financialResult: instrumentedFinancial,
          wearResult
        },
        lookup
      );

      return counter.reads;
    };

    const smallReads = measureWork(25, 4);
    const largeReads = measureWork(100, 4);
    const scaleRatio = largeReads / smallReads;

    // 4x fleet and flight count should scale linearly (~4x), nowhere near quadratic (~16x).
    expect(scaleRatio).toBeLessThan(4.5);
  });

  it("delivers a clear speedup over the unindexed baseline on a 100-aircraft, 400-flight fleet", () => {
    const save = buildSyntheticFleetSave(100, 4);
    const simulation = simulateScheduledFlightOutcomesForDay({
      save,
      operatingDate: OPERATING_DATE,
      randomSource: () => 0.999999
    });
    const iterations = 10;

    // Warm up JIT for both paths before timing.
    runUnindexedFinancialAndReportBaseline(save, simulation.outcomes, OPERATING_DATE);
    const warmupLookup = buildOperatingDayLookupIndex(save);
    const warmupFinance = applyFlightFinancialOutcomesWithIndex(
      save,
      simulation.outcomes,
      warmupLookup
    );
    const warmupWear = applyAircraftUsageOutcomes(warmupFinance, simulation.outcomes);
    buildDailyOperationsReportWithIndex(
      {
        date: OPERATING_DATE,
        flightOutcomes: simulation.outcomes,
        saveBefore: save,
        financialResult: warmupFinance,
        wearResult: warmupWear
      },
      warmupLookup
    );

    const baselineStart = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      runUnindexedFinancialAndReportBaseline(save, simulation.outcomes, OPERATING_DATE);
    }
    const baselineMs = performance.now() - baselineStart;

    const indexedStart = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      const lookup = buildOperatingDayLookupIndex(save);
      const financialResult = applyFlightFinancialOutcomesWithIndex(
        save,
        simulation.outcomes,
        lookup
      );
      const wearResult = applyAircraftUsageOutcomes(financialResult, simulation.outcomes);
      buildDailyOperationsReportWithIndex(
        {
          date: OPERATING_DATE,
          flightOutcomes: simulation.outcomes,
          saveBefore: save,
          financialResult,
          wearResult
        },
        lookup
      );
    }
    const indexedMs = performance.now() - indexedStart;

    expect(indexedMs).toBeLessThan(baselineMs / 2);
  });

  it("preserves first-match semantics for duplicate IDs and ignores non-flight transactions in daily reports", () => {
    const save = buildSyntheticFleetSave(2, 2);
    const firstAircraft = save.aircraft[0];
    const firstRoute = save.routes[0];
    const firstSchedule = save.schedules[0];
    const firstFlight = firstSchedule?.flights[0];
    if (!firstAircraft || !firstRoute || !firstSchedule || !firstFlight) {
      throw new Error("Synthetic save is missing expected entities.");
    }

    const duplicatedSave: SaveGame = {
      ...save,
      aircraft: [firstAircraft, { ...firstAircraft, condition: 10 }, ...save.aircraft.slice(1)],
      routes: [firstRoute, { ...firstRoute, fare: 9999 }, ...save.routes.slice(1)],
      schedules: [
        {
          ...firstSchedule,
          flights: [
            firstFlight,
            { ...firstFlight, blockTimeMinutes: 999 },
            ...firstSchedule.flights.slice(1)
          ]
        },
        ...save.schedules.slice(1)
      ]
    };

    const lookup = buildOperatingDayLookupIndex(duplicatedSave);
    expect(lookup.aircraftById.get(firstAircraft.id)?.condition).toBe(firstAircraft.condition);
    expect(lookup.routesById.get(firstRoute.id)?.fare).toBe(firstRoute.fare);
    expect(lookup.flightsById.get(firstFlight.id)?.blockTimeMinutes).toBe(
      firstFlight.blockTimeMinutes
    );

    const outcome: ScheduledFlightOutcome = {
      flightId: firstFlight.id,
      aircraftInstanceId: firstAircraft.id,
      operatingDate: OPERATING_DATE,
      operated: true,
      delayMinutes: 0,
      blockTimeActuallyFlownMinutes: firstFlight.blockTimeMinutes,
      readinessErrors: []
    };
    const financialResult = applyFlightFinancialOutcomes(duplicatedSave, [outcome]);
    const extraNonFlightTx = {
      id: "lease:non-flight",
      occurredAt: `${OPERATING_DATE}T00:00:00.000Z`,
      amount: -500,
      category: "aircraft-lease" as const,
      memo: "Monthly lease payment"
    };
    const duplicateRevenueTx = {
      id: "passenger-revenue:duplicate",
      occurredAt: `${OPERATING_DATE}T00:00:00.000Z`,
      amount: 999999,
      category: "passenger-revenue" as const,
      memo: "Duplicate revenue entry that should not override first match",
      flightId: firstFlight.id
    };

    const report = buildDailyOperationsReport({
      date: OPERATING_DATE,
      flightOutcomes: [outcome],
      saveBefore: duplicatedSave,
      financialResult: {
        ...financialResult,
        financeState: {
          ...financialResult.financeState,
          transactionHistory: [
            ...financialResult.financeState.transactionHistory,
            extraNonFlightTx,
            duplicateRevenueTx
          ]
        }
      },
      wearResult: financialResult
    });

    const firstRevenueTx = financialResult.financeState.transactionHistory.find(
      (tx) => tx.flightId === firstFlight.id && tx.category === "passenger-revenue"
    );
    expect(report.flights[0]?.revenue).toBe(firstRevenueTx?.amount);
  });
});
