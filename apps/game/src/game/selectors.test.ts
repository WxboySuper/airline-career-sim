import { describe, expect, it } from "vitest";

import type {
  AircraftTypeId,
  AirportId,
  ObjectiveId,
  OperationsReport,
  SaveGame
} from "@airline-career-sim/shared";

import {
  buildFirstSchedule,
  claimObjective,
  createCareerSave,
  openFirstRoute
} from "./actions";
import {
  formatOperatingDays,
  getFinanceSummary,
  getNextScheduledFlight,
  getPendingClaimObjective,
  getReportsNewestFirst,
  getRequirementProgressRows,
  getTrackedObjectiveId,
  getTrackedObjectiveView,
  getTransactionsNewestFirst,
  getUpcomingDayProgress
} from "./selectors";

const NOW = "2026-05-04T08:00:00.000Z";
const STARTER_AIRCRAFT_ID = "aircraft-type:aster-a8-courier" as AircraftTypeId;
const HOME_ID = "airport:kalo" as AirportId;
const DESTINATION_ID = "airport:kmcw" as AirportId;
const ROUTE_ID = "route:kalo-kmcw";
const OBJECTIVE_CHOOSE = "objective:choose-first-route" as ObjectiveId;
const OBJECTIVE_SCHEDULE = "objective:build-first-schedule" as ObjectiveId;

const createSave = (): SaveGame => {
  const created = createCareerSave(
    {
      airlineName: "Cedar Valley Air",
      founderName: "Jordan Vale",
      starterAirportId: HOME_ID,
      starterAircraftTypeId: STARTER_AIRCRAFT_ID,
      simulationPaceId: "standard",
      difficulty: "standard"
    },
    NOW
  );
  if (!created.ok) throw new Error(created.message);
  return created.save;
};

const unwrap = <T extends { ok: true } | { ok: false; message: string }>(
  result: T
): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(result.message);
  return result as Extract<T, { ok: true }>;
};

describe("objective selectors", () => {
  it("tracks the active objective, then surfaces a completed objective for claim", () => {
    const fresh = createSave();
    expect(getTrackedObjectiveId(fresh)).toBe(OBJECTIVE_CHOOSE);
    expect(getTrackedObjectiveView(fresh)).toMatchObject({
      objective: { id: OBJECTIVE_CHOOSE },
      progress: { status: "active" },
      pendingClaim: false,
      claimed: false
    });

    const opened = unwrap(openFirstRoute(fresh, DESTINATION_ID)).save;
    expect(getTrackedObjectiveId(opened)).toBeUndefined();
    expect(getPendingClaimObjective(opened)?.objective.id).toBe(OBJECTIVE_CHOOSE);
    expect(getTrackedObjectiveView(opened)).toMatchObject({
      objective: { id: OBJECTIVE_CHOOSE },
      pendingClaim: true,
      claimed: false
    });

    const claimed = unwrap(claimObjective(opened, OBJECTIVE_CHOOSE)).save;
    expect(getTrackedObjectiveView(claimed)).toMatchObject({
      objective: { id: OBJECTIVE_SCHEDULE },
      progress: { status: "active" },
      pendingClaim: false
    });
  });

  it("falls back to the first active objective and returns null when nothing applies", () => {
    const fresh = createSave();
    const withoutMirrors: SaveGame = {
      ...fresh,
      trackedObjectiveId: undefined,
      objectiveState: { ...fresh.objectiveState, trackedObjectiveId: undefined },
      airline: { ...fresh.airline, activeTrackedObjectiveId: undefined }
    };
    expect(getTrackedObjectiveId(withoutMirrors)).toBeUndefined();
    expect(getTrackedObjectiveView(withoutMirrors)?.objective.id).toBe(OBJECTIVE_CHOOSE);

    const noObjectives: SaveGame = {
      ...withoutMirrors,
      objectiveState: { ...withoutMirrors.objectiveState, activeObjectiveIds: [] }
    };
    expect(getTrackedObjectiveView(noObjectives)).toBeNull();
  });

  it("returns a claimed completed tracked objective when no pending claim exists", () => {
    const opened = unwrap(openFirstRoute(createSave(), DESTINATION_ID)).save;
    const claimed = unwrap(claimObjective(opened, OBJECTIVE_CHOOSE)).save;
    const pointedBack: SaveGame = {
      ...claimed,
      objectiveState: { ...claimed.objectiveState, trackedObjectiveId: OBJECTIVE_CHOOSE },
      trackedObjectiveId: OBJECTIVE_CHOOSE,
      airline: { ...claimed.airline, activeTrackedObjectiveId: OBJECTIVE_CHOOSE }
    };

    expect(getTrackedObjectiveView(pointedBack)).toMatchObject({
      objective: { id: OBJECTIVE_CHOOSE },
      claimed: true,
      pendingClaim: false
    });
  });

  it("prefers the highest-order completed unclaimed objective for a claim", () => {
    const opened = unwrap(openFirstRoute(createSave(), DESTINATION_ID)).save;
    const withTwoCompleted: SaveGame = {
      ...opened,
      objectiveProgress: opened.objectiveProgress.map((progress) => {
        if (progress.objectiveId === OBJECTIVE_CHOOSE) return progress;
        if (progress.objectiveId === OBJECTIVE_SCHEDULE) {
          return { ...progress, status: "complete" as const, completedAt: NOW };
        }
        return progress;
      })
    };

    expect(getPendingClaimObjective(withTwoCompleted)?.objective.id).toBe(OBJECTIVE_SCHEDULE);
  });

  it("builds requirement progress rows with defaults", () => {
    const fresh = createSave();
    const objective = fresh.objectives.find((item) => item.id === OBJECTIVE_CHOOSE);
    const progress = fresh.objectiveProgress.find((item) => item.objectiveId === OBJECTIVE_CHOOSE);
    if (!objective || !progress) throw new Error("Missing objective fixture.");
    const rows = getRequirementProgressRows(objective, progress);
    expect(rows).toEqual([
      {
        id: "select-eligible-founder-route",
        type: "choose-route",
        description: "Select one eligible founder route from the starting airport.",
        current: 0,
        target: 1,
        met: false
      }
    ]);

    const objectiveWithoutTarget = {
      ...objective,
      requirements: objective.requirements.map((requirement) => ({
        ...requirement,
        targetValue: undefined
      }))
    };
    const progressed = {
      ...progress,
      requirementProgress: { "select-eligible-founder-route": 1 }
    };
    expect(getRequirementProgressRows(objectiveWithoutTarget, progressed)[0]).toMatchObject({
      target: 1,
      current: 1,
      met: true
    });
  });
});

describe("schedule and clock selectors", () => {
  it("selects the earliest active scheduled flight and formats operating days", () => {
    const fresh = createSave();
    expect(getNextScheduledFlight(fresh)).toBeNull();
    expect(formatOperatingDays(["mon", "wed", "fun"])).toBe("Mon, Wed, fun");

    const withRoute = unwrap(openFirstRoute(fresh, DESTINATION_ID)).save;
    const withSchedule = unwrap(buildFirstSchedule(withRoute, ROUTE_ID as never, "08:00", 35)).save;
    const next = getNextScheduledFlight(withSchedule);
    expect(next).toMatchObject({
      departureTimeLocal: "08:00",
      originCode: "ALO",
      destinationCode: "MCW",
      status: "active"
    });
    expect(next?.daysOfOperation).toContain("mon");

    const withInactive: SaveGame = {
      ...withSchedule,
      schedules: [
        ...withSchedule.schedules.map((schedule) => ({
          ...schedule,
          flights: schedule.flights.map((flight) => ({
            ...flight,
            status: "paused" as const
          }))
        })),
        {
          ...withSchedule.schedules[0],
          id: "schedule:inactive" as never,
          status: "paused" as const
        }
      ]
    };
    expect(getNextScheduledFlight(withInactive)).toBeNull();
  });

  it("falls back to airport IDs when flight airport references are missing", () => {
    const withSchedule = unwrap(
      buildFirstSchedule(
        unwrap(openFirstRoute(createSave(), DESTINATION_ID)).save,
        ROUTE_ID as never,
        "08:00",
        35
      )
    ).save;
    const noAirports: SaveGame = { ...withSchedule, airports: [] };
    const next = getNextScheduledFlight(noAirports);
    expect(next).toMatchObject({
      originCode: HOME_ID,
      destinationCode: DESTINATION_ID
    });
  });

  it("computes countdown progress from the saved pace anchor", () => {
    const save = createSave();
    expect(getUpcomingDayProgress(save, NOW)).toMatchObject({
      requiredMs: 3_600_000,
      remainingMs: 3_600_000,
      fraction: 0
    });
    expect(getUpcomingDayProgress(save, "2026-05-04T08:15:00.000Z")).toMatchObject({
      elapsedMs: 900_000,
      remainingMs: 2_700_000,
      fraction: 0.25
    });
    expect(getUpcomingDayProgress(save, "2026-05-04T09:00:00.000Z")).toMatchObject({
      remainingMs: 0,
      fraction: 0
    });
    expect(getUpcomingDayProgress(save, "bad")).toBeNull();
    expect(
      getUpcomingDayProgress(
        { ...save, simulationPace: { ...save.simulationPace, realMinutesPerGameDay: 0 } },
        NOW
      )
    ).toBeNull();
  });
});

describe("finance and report selectors", () => {
  it("summarizes real transactions and orders categories deterministically", () => {
    const save = createSave();
    expect(getFinanceSummary(save)).toEqual({
      income: 0,
      expenses: 0,
      net: 0,
      transactionCount: 0,
      categories: []
    });
    const transaction = {
      occurredAt: NOW,
      memo: "test",
      relatedAircraftId: save.aircraft[0]?.id,
      category: "other" as const
    };
    const withTransactions: SaveGame = {
      ...save,
      financeState: {
        ...save.financeState,
        transactionHistory: [
          { ...transaction, id: "t1", amount: 500, category: "passenger-revenue" },
          { ...transaction, id: "t2", amount: -200, category: "fuel" },
          { ...transaction, id: "t3", amount: -300, category: "maintenance" },
          { ...transaction, id: "t4", amount: 100, category: "other" }
        ]
      }
    };

    expect(getFinanceSummary(withTransactions)).toEqual({
      income: 600,
      expenses: 500,
      net: 100,
      transactionCount: 4,
      categories: [
        { category: "maintenance", total: -300 },
        { category: "fuel", total: -200 },
        { category: "passenger-revenue", total: 500 },
        { category: "other", total: 100 }
      ].sort((left, right) => {
        const difference = Math.abs(right.total) - Math.abs(left.total);
        return difference !== 0 ? difference : left.category.localeCompare(right.category);
      })
    });
    expect(getTransactionsNewestFirst(withTransactions).map((item) => item.id)).toEqual([
      "t4",
      "t3",
      "t2",
      "t1"
    ]);
  });

  it("orders persisted reports newest first with a stable date tie-breaker", () => {
    const save = createSave();
    const makeReport = (id: string, createdAt: string, startsAt: string): OperationsReport => ({
      id: id as OperationsReport["id"],
      reportType: "daily-summary",
      createdAt,
      simulatedTimeRange: { startsAt, endsAt: startsAt },
      flightsOperated: 0,
      passengersCarried: 0,
      revenue: 0,
      costs: 0,
      profitLoss: 0,
      reliability: 100,
      aircraftConditionChanges: [],
      contractProgress: [],
      objectiveProgress: [],
      warnings: []
    });
    const reports = [
      makeReport("report:a", NOW, "2026-05-04T00:00:00.000Z"),
      makeReport("report:b", "2026-05-05T08:00:00.000Z", "2026-05-04T00:00:00.000Z"),
      makeReport("report:c", "2026-05-05T08:00:00.000Z", "2026-05-05T00:00:00.000Z")
    ];
    expect(getReportsNewestFirst({ ...save, reports }).map((report) => report.id)).toEqual([
      "report:c",
      "report:b",
      "report:a"
    ]);
  });
});
