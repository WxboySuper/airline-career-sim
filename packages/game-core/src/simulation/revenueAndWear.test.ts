import { describe, expect, it } from "vitest";

import type { AirportId, SaveGame, UserId } from "@airline-career-sim/shared";

import {
  applyAircraftUsageOutcomes,
  applyFlightFinancialOutcomes,
  runActOneOpeningCoreLoop
} from "../index";
import type { ScheduledFlightOutcome } from "./types";

const createScheduledSave = (): SaveGame => {
  const opening = runActOneOpeningCoreLoop({
    userId: "user:revenue-wear-test" as UserId,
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
  return opening.value.finalSave;
};

const createOutcome = (
  save: SaveGame,
  options: { operated: boolean; blockMinutes: number }
): ScheduledFlightOutcome => {
  const flight = save.schedules[0]?.flights[0];
  if (!flight) throw new Error("Scheduled test flight is missing.");
  return {
    flightId: flight.id,
    aircraftInstanceId: flight.aircraftInstanceId,
    operatingDate: "2026-05-11",
    operated: options.operated,
    delayMinutes: 0,
    blockTimeActuallyFlownMinutes: options.blockMinutes,
    readinessErrors: []
  };
};

const netFlightCash = (save: SaveGame, blockMinutes: number): number => {
  const outcome = createOutcome(save, { operated: true, blockMinutes });
  const result = applyFlightFinancialOutcomes(save, [outcome]);
  return result.financeState.currentCash - save.financeState.currentCash;
};

describe("applyFlightFinancialOutcomes", () => {
  it("credits more revenue for a longer route with the same passenger load", () => {
    const save = createScheduledSave();
    const route = save.routes[0];
    if (!route) throw new Error("Scheduled test route is missing.");
    const highDemandSave = {
      ...save,
      routes: save.routes.map((item) =>
        item.id === route.id
          ? {
              ...item,
              fare: 200,
              marketPlaceholder: { ...item.marketPlaceholder, localPassengerInterest: 100 }
            }
          : item
      )
    };
    const longerRouteSave = {
      ...highDemandSave,
      routes: highDemandSave.routes.map((item) =>
        item.id === route.id ? { ...item, distanceNm: item.distanceNm * 2 } : item
      )
    };
    const outcome = createOutcome(highDemandSave, { operated: true, blockMinutes: 60 });
    const shortRevenue = applyFlightFinancialOutcomes(highDemandSave, [outcome]).financeState
      .transactionHistory[0]?.amount;
    const longOutcome = createOutcome(longerRouteSave, { operated: true, blockMinutes: 60 });
    const longRevenue = applyFlightFinancialOutcomes(longerRouteSave, [longOutcome]).financeState
      .transactionHistory[0]?.amount;

    expect(longRevenue).toBeGreaterThan(shortRevenue ?? 0);
  });

  it("increases operating costs with block time and has profitable and unprofitable cases", () => {
    const baseSave = createScheduledSave();
    const route = baseSave.routes[0];
    if (!route) throw new Error("Scheduled test route is missing.");
    const profitableSave = {
      ...baseSave,
      routes: baseSave.routes.map((item) =>
        item.id === route.id
          ? {
              ...item,
              fare: 300,
              distanceNm: 100,
              marketPlaceholder: { ...item.marketPlaceholder, localPassengerInterest: 100 }
            }
          : item
      )
    };
    const unprofitableSave = {
      ...baseSave,
      aircraftTypes: baseSave.aircraftTypes.map((item) => ({
        ...item,
        operatingCostRating: 100,
        maintenanceCostRating: 100
      })),
      routes: baseSave.routes.map((item) =>
        item.id === route.id
          ? {
              ...item,
              fare: 1,
              distanceNm: 100,
              marketPlaceholder: { ...item.marketPlaceholder, localPassengerInterest: 0 }
            }
          : item
      )
    };

    const shortTransactions = applyFlightFinancialOutcomes(baseSave, [
      createOutcome(baseSave, { operated: true, blockMinutes: 60 })
    ]).financeState.transactionHistory;
    const longerTransactions = applyFlightFinancialOutcomes(baseSave, [
      createOutcome(baseSave, { operated: true, blockMinutes: 120 })
    ]).financeState.transactionHistory;
    const shortCost = Math.abs(shortTransactions[1]?.amount ?? 0);
    const longerCost = Math.abs(longerTransactions[1]?.amount ?? 0);

    expect(longerCost).toBeGreaterThan(shortCost);
    expect(netFlightCash(profitableSave, 60)).toBeGreaterThan(0);
    expect(netFlightCash(unprofitableSave, 600)).toBeLessThan(0);
  });

  it("leaves cash and transaction history unchanged for cancelled flights", () => {
    const save = createScheduledSave();
    const cancelled = createOutcome(save, { operated: false, blockMinutes: 0 });
    const result = applyFlightFinancialOutcomes(save, [cancelled]);

    expect(result).toBe(save);
    expect(result.airline.cash).toBe(save.airline.cash);
    expect(result.financeState.transactionHistory).toEqual(save.financeState.transactionHistory);
  });

  it("does not mutate the original save when applying operated flight finances", () => {
    const save = createScheduledSave();
    const originalCash = save.airline.cash;
    const originalTransactions = [...save.financeState.transactionHistory];
    const result = applyFlightFinancialOutcomes(save, [
      createOutcome(save, { operated: true, blockMinutes: 60 })
    ]);

    expect(result).not.toBe(save);
    expect(result.airline.cash).toBe(result.financeState.currentCash);
    expect(save.airline.cash).toBe(originalCash);
    expect(save.financeState.transactionHistory).toEqual(originalTransactions);
  });
});

describe("applyAircraftUsageOutcomes", () => {
  it("adds flight hours and cycles and lowers condition for operated flights", () => {
    const save = createScheduledSave();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Test aircraft is missing.");
    const result = applyAircraftUsageOutcomes(save, [
      createOutcome(save, { operated: true, blockMinutes: 120 })
    ]);
    const updatedAircraft = result.aircraft.find((item) => item.id === aircraft.id);

    expect(updatedAircraft?.flightHours).toBe(aircraft.flightHours + 2);
    expect(updatedAircraft?.cycles).toBe(aircraft.cycles + 1);
    expect(updatedAircraft?.condition).toBeLessThan(aircraft.condition);
  });

  it("never lowers condition below zero and does not change aircraft for cancelled flights", () => {
    const save = createScheduledSave();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Test aircraft is missing.");
    const lowConditionSave = {
      ...save,
      aircraft: save.aircraft.map((item) =>
        item.id === aircraft.id ? { ...item, condition: 0.05 } : item
      )
    };
    const outcome = createOutcome(lowConditionSave, { operated: true, blockMinutes: 60 });
    const worn = applyAircraftUsageOutcomes(lowConditionSave, [outcome]);
    const cancelled = createOutcome(save, { operated: false, blockMinutes: 0 });

    expect(worn.aircraft.find((item) => item.id === aircraft.id)?.condition).toBe(0);
    expect(applyAircraftUsageOutcomes(save, [cancelled])).toBe(save);
  });

  it("does not mutate the original save", () => {
    const save = createScheduledSave();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Test aircraft is missing.");
    const result = applyAircraftUsageOutcomes(save, [
      createOutcome(save, { operated: true, blockMinutes: 60 })
    ]);

    expect(result).not.toBe(save);
    expect(save.aircraft[0]).toEqual(aircraft);
    expect(result.aircraft[0]?.flightHours).toBe(aircraft.flightHours + 1);
  });
});
