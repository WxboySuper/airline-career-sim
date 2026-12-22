import { describe, expect, it } from "vitest";

import { aircraftTypes, startingAirportChoices } from "@airline-career-sim/game-data";
import {
  aircraftInstanceIdSchema,
  aircraftScheduleSchema,
  contractIdSchema,
  contractSchema,
  flightIdSchema,
  routeIdSchema,
  scheduledFlightSchema,
  type Contract,
  type ContractId,
  type FlightId,
  type RouteId,
  type SaveGame
} from "@airline-career-sim/shared";

import { createNewAirlineSave } from "../index.js";
import type { DailyOperationsReport } from "../simulation/dailyReport.js";
import type { ScheduledFlightOutcome } from "../simulation/types.js";
import { updateContractProgressFromOperations, type ContractProgressResult } from "./progress.js";

const CURRENT_GAME_TIME = "2026-05-04T08:00:00.000-05:00";
const SHUTTLE_ROUTE: RouteId = routeIdSchema.parse("route:shuttle");
const OTHER_ROUTE: RouteId = routeIdSchema.parse("route:other");
const SHUTTLE_CONTRACT: ContractId = contractIdSchema.parse("contract:weekend-shuttle");
const RELIABILITY_CONTRACT: ContractId = contractIdSchema.parse("contract:reliability");
const OFFERED_CONTRACT: ContractId = contractIdSchema.parse("contract:offered");
const DAY_ONE = "2026-05-04";
const DAY_TWO = "2026-05-05";

/**
 * Builds a fresh Act 1 save with one schedule holding the given flights.
 *
 * @param flightIds - Flight IDs on the schedule and the route each one flies.
 * @returns A save whose schedule resolves each flight to its route.
 */
const saveWithFlights = (flightIds: ReadonlyArray<[FlightId, RouteId]>): SaveGame => {
  const base = createNewAirlineSave({
    userId: "user:contract-progress-test",
    airlineName: "Cedar Valley Air",
    airlineCode: "CVA",
    founderName: "Contract Tester",
    starterAirportId: startingAirportChoices[0]?.id,
    starterAircraftTypeId: aircraftTypes.find((item) => item.starterAircraft)?.id,
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: CURRENT_GAME_TIME,
    currentGameTime: CURRENT_GAME_TIME
  });
  const aircraftId = base.aircraft[0]?.id;
  const flights = flightIds.map(([id, routeId]) =>
    scheduledFlightSchema.parse({
      id,
      routeId,
      aircraftInstanceId: aircraftId,
      originAirportId: startingAirportChoices[0]?.id,
      destinationAirportId: startingAirportChoices[1]?.id,
      departureTimeLocal: "08:00",
      blockTimeMinutes: 60,
      turnTimeMinutes: 30,
      daysOfOperation: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
      status: "active"
    })
  );
  const schedule = aircraftScheduleSchema.parse({
    id: "schedule:main",
    airlineId: base.airline.id,
    aircraftInstanceId: aircraftId,
    baseAirportId: startingAirportChoices[0]?.id,
    flights,
    status: "active",
    warnings: []
  });
  return { ...base, schedules: [schedule] };
};

/**
 * Builds a contract with the requirements under test.
 *
 * @param id - Contract ID.
 * @param status - Lifecycle status of the contract.
 * @param requirements - Requirement definitions in order.
 * @param requirementProgress - Stored progress, when the contract has any.
 * @returns A parsed contract.
 */
const buildContract = (
  id: ContractId,
  status: Contract["status"],
  requirements: unknown[],
  requirementProgress?: number[]
): Contract =>
  contractSchema.parse({
    id,
    type: "private",
    title: "Test contract",
    client: "Test client",
    sender: "Test sender",
    requirements,
    rewards: {},
    penalties: [],
    status,
    ...(requirementProgress ? { requirementProgress } : {})
  });

const operateShuttle = {
  type: "operate-route",
  description: "Operate the shuttle.",
  targetValue: 4,
  routeId: SHUTTLE_ROUTE
};
const operateAnyRoute = {
  type: "operate-route",
  description: "Operate any route.",
  targetValue: 10
};
const reliabilityEighty = {
  type: "maintain-reliability",
  description: "Keep reliability.",
  targetValue: 80
};
const carryPassengers = {
  type: "carry-passengers",
  description: "Carry passengers.",
  targetValue: 18
};
const airportAccess = { type: "airport-access", description: "Reach the airport.", airportIds: [] };

/**
 * Builds a flight outcome for the test aircraft.
 *
 * @param flightId - Flight the outcome describes.
 * @param operatingDate - Operating date of the outcome.
 * @param operated - Whether the flight operated.
 * @returns A flight outcome with the fields the progress code reads.
 */
const outcome = (
  flightId: FlightId,
  operatingDate: string,
  operated: boolean
): ScheduledFlightOutcome => ({
  flightId,
  aircraftInstanceId: aircraftInstanceIdSchema.parse("aircraft:test"),
  operatingDate,
  operated,
  delayMinutes: 0,
  blockTimeActuallyFlownMinutes: operated ? 60 : 0,
  readinessErrors: [],
  ...(operated ? {} : { cancellationReason: "mechanical-failure" as const })
});

/**
 * Builds a daily report whose flights have the given statuses.
 *
 * @param date - Operating date of the report.
 * @param statuses - Flight IDs and whether each one was cancelled.
 * @returns A daily report holding one line per flight.
 */
const reportFor = (
  date: string,
  statuses: ReadonlyArray<[FlightId, boolean | "delayed"]>
): DailyOperationsReport => ({
  date,
  flights: statuses.map(([flightId, state]) => {
    const status = state === "delayed" ? "delayed" : state ? "cancelled" : "completed";
    return {
      flightId,
      aircraftInstanceId: aircraftInstanceIdSchema.parse("aircraft:test"),
      status,
      delayMinutes: status === "delayed" ? 20 : 0,
      ...(status === "cancelled" ? { cancellationReason: "mechanical-failure" as const } : {}),
      revenue: 0,
      operatingCost: 0,
      maintenanceCost: 0
    };
  }),
  totals: { revenue: 0, operatingCost: 0, maintenanceCost: 0, net: 0 },
  aircraftConditionChanges: [],
  notableEvents: []
});

/**
 * Unwraps a successful progress update and fails the test on a structured error.
 *
 * @param result - Result returned by the progress update.
 * @returns The updated save.
 */
const updatedSave = (result: ContractProgressResult): SaveGame => {
  if (!result.ok) {
    throw new Error(`Expected progress update to succeed, got ${result.error.code}`);
  }
  return result.value;
};

/**
 * Reads one contract's stored requirement progress from a save.
 *
 * @param save - Save to inspect.
 * @param contractId - Contract to find.
 * @returns The stored progress array, or an empty array when the contract is missing.
 */
const progressOf = (save: SaveGame, contractId: ContractId): number[] =>
  save.contracts.find((contract) => contract.id === contractId)?.requirementProgress ?? [];

/**
 * Creates a save holding the given contracts, with the test flights scheduled.
 *
 * @param contracts - Contracts the save holds.
 * @returns The save with those contracts.
 */
const withContracts = (contracts: Contract[]): SaveGame => ({
  ...saveWithFlights([
    [flightIdSchema.parse("flight:s1"), SHUTTLE_ROUTE],
    [flightIdSchema.parse("flight:s2"), SHUTTLE_ROUTE],
    [flightIdSchema.parse("flight:o1"), OTHER_ROUTE]
  ]),
  contracts
});

describe("updateContractProgressFromOperations", () => {
  describe("operate-route requirements", () => {
    it("advances a route requirement by the operated flights on that route", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle], [0])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [
            outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true),
            outcome(flightIdSchema.parse("flight:s2"), DAY_ONE, true)
          ]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([2]);
    });

    it("does not count cancelled flights as operated", () => {
      const save = withContracts([buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle])]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [
            outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, false),
            outcome(flightIdSchema.parse("flight:s2"), DAY_ONE, true)
          ]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([1]);
    });

    it("ignores operated flights on other routes for a route-bound requirement", () => {
      const save = withContracts([buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle])]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:o1"), DAY_ONE, true)]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([0]);
    });

    it("counts every operated flight when the requirement names no route", () => {
      const save = withContracts([buildContract(SHUTTLE_CONTRACT, "active", [operateAnyRoute])]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [
            outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true),
            outcome(flightIdSchema.parse("flight:o1"), DAY_ONE, true)
          ]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([2]);
    });

    it("caps progress at the target so extra flights do not overfill the requirement", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle], [3])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [
            outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true),
            outcome(flightIdSchema.parse("flight:s2"), DAY_ONE, true)
          ]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([4]);
    });

    it("adds to progress across separate days", () => {
      const save = withContracts([buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle])]);
      const dayOne = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );
      const dayTwo = updatedSave(
        updateContractProgressFromOperations(dayOne, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s2"), DAY_TWO, true)]
        })
      );

      expect(progressOf(dayTwo, SHUTTLE_CONTRACT)).toEqual([2]);
    });
  });

  describe("maintain-reliability requirements", () => {
    it("reads reliability as a percentage that meets the threshold when every flight operated", () => {
      const flights = Array.from({ length: 5 }, (_, index) =>
        flightIdSchema.parse(`flight:s${index + 1}`)
      );
      const save = withContracts([
        buildContract(RELIABILITY_CONTRACT, "active", [reliabilityEighty])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: flights.map((id) => outcome(id, DAY_ONE, true))
        })
      );

      expect(progressOf(next, RELIABILITY_CONTRACT)).toEqual([80]);
    });

    it("stores the rounded-down percentage, not the operated flight count", () => {
      const flights = Array.from({ length: 24 }, (_, index) =>
        flightIdSchema.parse(`flight:r${index + 1}`)
      );
      const save = withContracts([
        buildContract(RELIABILITY_CONTRACT, "active", [reliabilityEighty])
      ]);
      const outcomes = flights.map((id, index) => outcome(id, DAY_ONE, index < 19));
      const next = updatedSave(
        updateContractProgressFromOperations(save, { flightOutcomes: outcomes })
      );

      expect(progressOf(next, RELIABILITY_CONTRACT)).toEqual([79]);
    });

    it("leaves the requirement short of its threshold when reliability is below it", () => {
      const save = withContracts([
        buildContract(RELIABILITY_CONTRACT, "active", [reliabilityEighty])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [
            outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true),
            outcome(flightIdSchema.parse("flight:s2"), DAY_ONE, false)
          ]
        })
      );

      expect(progressOf(next, RELIABILITY_CONTRACT)).toEqual([50]);
    });

    it("uses the lowest daily share so one weak day lowers the reading", () => {
      const save = withContracts([
        buildContract(RELIABILITY_CONTRACT, "active", [reliabilityEighty])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [
            outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true),
            outcome(flightIdSchema.parse("flight:s2"), DAY_TWO, false),
            outcome(flightIdSchema.parse("flight:o1"), DAY_TWO, true)
          ]
        })
      );

      expect(progressOf(next, RELIABILITY_CONTRACT)).toEqual([50]);
    });

    it("replaces the reading each day instead of adding to it", () => {
      const save = withContracts([
        buildContract(RELIABILITY_CONTRACT, "active", [reliabilityEighty], [40])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );

      expect(progressOf(next, RELIABILITY_CONTRACT)).toEqual([80]);
    });

    it("keeps the current reading when the day had no scheduled flights", () => {
      const save = withContracts([
        buildContract(RELIABILITY_CONTRACT, "active", [reliabilityEighty], [60])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          dailyReport: reportFor(DAY_ONE, [])
        })
      );

      expect(progressOf(next, RELIABILITY_CONTRACT)).toEqual([60]);
    });

    it("keeps the current reading when the requirement has no threshold", () => {
      const noThreshold = { type: "maintain-reliability", description: "Keep reliability." };
      const save = withContracts([
        buildContract(RELIABILITY_CONTRACT, "active", [noThreshold], [5])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );

      expect(progressOf(next, RELIABILITY_CONTRACT)).toEqual([5]);
    });

    it("counts delayed report flights as operated and cancelled flights as not operated", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle, reliabilityEighty])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          dailyReport: reportFor(DAY_ONE, [
            [flightIdSchema.parse("flight:s1"), "delayed"],
            [flightIdSchema.parse("flight:s2"), "delayed"],
            [flightIdSchema.parse("flight:o1"), true]
          ])
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([2, 66]);
    });
  });

  describe("active contracts only", () => {
    it("leaves offered, complete, and failed contracts untouched", () => {
      const offered = buildContract(OFFERED_CONTRACT, "offered", [operateShuttle]);
      const complete = buildContract(
        contractIdSchema.parse("contract:done"),
        "complete",
        [operateShuttle],
        [4]
      );
      const failed = buildContract(
        contractIdSchema.parse("contract:failed"),
        "failed",
        [operateShuttle],
        [1]
      );
      const save = withContracts([offered, complete, failed]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );

      expect(next.contracts).toEqual(save.contracts);
    });

    it("advances only the active contract when the save holds several", () => {
      const active = buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle]);
      const offered = buildContract(OFFERED_CONTRACT, "offered", [operateShuttle]);
      const save = withContracts([active, offered]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([1]);
      expect(next.contracts.find((item) => item.id === OFFERED_CONTRACT)).toEqual(offered);
    });
  });

  describe("requirement types the operations cannot measure", () => {
    it("leaves carry-passengers and airport-access requirements alone", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "active", [carryPassengers, airportAccess], [7, 1])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([7, 1]);
    });

    it("starts unmeasurable requirements at zero when no progress is stored", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "active", [carryPassengers, operateShuttle])
      ]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([0, 1]);
    });
  });

  describe("counting a day once", () => {
    it("counts flights once when outcomes and the report describe the same date", () => {
      const save = withContracts([buildContract(SHUTTLE_CONTRACT, "active", [operateAnyRoute])]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [
            outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true),
            outcome(flightIdSchema.parse("flight:s2"), DAY_ONE, true)
          ],
          dailyReport: reportFor(DAY_ONE, [
            [flightIdSchema.parse("flight:s1"), false],
            [flightIdSchema.parse("flight:s2"), false]
          ])
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([2]);
    });

    it("uses the report alone when no outcome describes its date", () => {
      const save = withContracts([buildContract(SHUTTLE_CONTRACT, "active", [operateAnyRoute])]);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          dailyReport: reportFor(DAY_ONE, [
            [flightIdSchema.parse("flight:s1"), false],
            [flightIdSchema.parse("flight:s2"), true]
          ])
        })
      );

      expect(progressOf(next, SHUTTLE_CONTRACT)).toEqual([1]);
    });
  });

  describe("purity and failure", () => {
    it("never mutates the input save", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle, reliabilityEighty])
      ]);
      const before = structuredClone(save);
      const next = updatedSave(
        updateContractProgressFromOperations(save, {
          flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
        })
      );

      expect(save).toEqual(before);
      expect(next).not.toBe(save);
    });

    it("refuses to guess when stored progress does not match the requirements", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "active", [operateShuttle, reliabilityEighty], [1])
      ]);
      const result = updateContractProgressFromOperations(save, {
        flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
      });

      expect(result).toEqual({
        ok: false,
        error: {
          code: "contract-progress-mismatch",
          contractId: SHUTTLE_CONTRACT,
          expectedLength: 2,
          actualLength: 1
        }
      });
    });

    it("does not check stored progress length on inactive contracts", () => {
      const save = withContracts([
        buildContract(SHUTTLE_CONTRACT, "complete", [operateShuttle, reliabilityEighty], [1])
      ]);
      const result = updateContractProgressFromOperations(save, {
        flightOutcomes: [outcome(flightIdSchema.parse("flight:s1"), DAY_ONE, true)]
      });

      expect(result.ok).toBe(true);
    });
  });
});
