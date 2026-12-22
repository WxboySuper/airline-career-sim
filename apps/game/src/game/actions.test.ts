import { describe, expect, it } from "vitest";

import type {
  AircraftTypeId,
  AirportId,
  ObjectiveId,
  RouteId,
  SaveGame
} from "@airline-career-sim/shared";

import {
  advanceOperationsTick,
  buildFirstSchedule,
  claimObjective,
  completeReadyObjectives,
  createCareerSave,
  deriveAirlineCode,
  markInboxMessageRead,
  openFirstRoute,
  pauseGame,
  resumeGame,
  reviewFinance,
  reviewMaintenance,
  reviewOperationsReport,
  syncObjectiveProgressFromState
} from "./actions";

const NOW = "2026-05-04T08:00:00.000Z";
const STARTER_AIRCRAFT_ID = "aircraft-type:aster-a8-courier" as AircraftTypeId;
const HOME_ID = "airport:kccy" as AirportId;
const DESTINATION_ID = "airport:kmcw" as AirportId;
const ROUTE_ID = "route:kccy-kmcw" as RouteId;
const OBJECTIVE_CHOOSE = "objective:choose-first-route" as ObjectiveId;
const OBJECTIVE_SCHEDULE = "objective:build-first-schedule" as ObjectiveId;
const OBJECTIVE_RUN = "objective:run-first-operating-period" as ObjectiveId;
const OBJECTIVE_REVIEW = "objective:review-first-report" as ObjectiveId;

const createSave = (overrides: Partial<Parameters<typeof createCareerSave>[0]> = {}): SaveGame => {
  const created = createCareerSave(
    {
      airlineName: "Cedar Valley Air",
      founderName: "Jordan Vale",
      starterAirportId: HOME_ID,
      starterAircraftTypeId: STARTER_AIRCRAFT_ID,
      simulationPaceId: "standard",
      difficulty: "standard",
      ...overrides
    },
    NOW
  );
  if (!created.ok) throw new Error(created.message);
  return created.save;
};

const unwrapAction = <T extends { ok: true } | { ok: false; message: string }>(
  result: T
): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(result.message);
  return result as Extract<T, { ok: true }>;
};

const advanceToRunObjective = (): SaveGame => {
  let save = createSave();
  const route = unwrapAction(openFirstRoute(save, DESTINATION_ID));
  save = route.save;
  save = unwrapAction(claimObjective(save, OBJECTIVE_CHOOSE)).save;
  const schedule = unwrapAction(buildFirstSchedule(save, ROUTE_ID, "08:00", 35));
  save = schedule.save;
  save = unwrapAction(claimObjective(save, OBJECTIVE_SCHEDULE)).save;
  return save;
};

describe("career setup actions", () => {
  it("derives a valid uppercase airline code from each name", () => {
    expect(deriveAirlineCode("Cedar Valley Air")).toBe("CVA");
    expect(deriveAirlineCode("Air")).toBe("AIR");
    expect(deriveAirlineCode("X")).toBe("XX");
    expect(deriveAirlineCode("123")).toBe("123");
    expect(deriveAirlineCode("   ")).toBe("AIR");
  });

  it("validates required fields and maps bootstrap errors to messages", () => {
    expect(
      createCareerSave(
        {
          airlineName: "  ",
          founderName: "Jordan Vale",
          starterAirportId: HOME_ID,
          starterAircraftTypeId: STARTER_AIRCRAFT_ID,
          simulationPaceId: "standard",
          difficulty: "standard"
        },
        NOW
      )
    ).toEqual({ ok: false, message: "Airline name is required." });
    expect(
      createCareerSave(
        {
          airlineName: "Cedar Valley Air",
          founderName: " ",
          starterAirportId: HOME_ID,
          starterAircraftTypeId: STARTER_AIRCRAFT_ID,
          simulationPaceId: "standard",
          difficulty: "standard"
        },
        NOW
      )
    ).toEqual({ ok: false, message: "Founder name is required." });
    expect(
      createCareerSave(
        {
          airlineName: "Cedar Valley Air",
          founderName: "Jordan Vale",
          starterAirportId: "airport:missing" as AirportId,
          starterAircraftTypeId: STARTER_AIRCRAFT_ID,
          simulationPaceId: "standard",
          difficulty: "standard"
        },
        NOW
      )
    ).toMatchObject({ ok: false, message: expect.stringContaining("Starter airport not found") });
  });

  it("creates a paused career with real game-core starter state", () => {
    const save = createSave();

    expect(save.airline.name).toBe("Cedar Valley Air");
    expect(save.airline.code).toBe("CVA");
    expect(save.simulationConfig.paused).toBe(true);
    expect(save.currentGameTime).toBe(NOW);
    expect(save.airports.map((airport) => airport.id)).toContain(HOME_ID);
    expect(save.airports.map((airport) => airport.id)).toContain(DESTINATION_ID);
    expect(save.unlockedAirportIds).toEqual(expect.arrayContaining([HOME_ID, DESTINATION_ID]));
  });
});

describe("objective progress and route actions", () => {
  it("opens the first route and completes the choose-route objective", () => {
    const save = createSave();

    const result = openFirstRoute(save, DESTINATION_ID);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.completedObjectiveIds).toEqual([OBJECTIVE_CHOOSE]);
    expect(result.save.routes).toHaveLength(1);
    expect(result.save.routes[0]?.id).toBe(ROUTE_ID);
    expect(result.save.simulationConfig.paused).toBe(true);
    expect(
      result.save.objectiveProgress.find((progress) => progress.objectiveId === OBJECTIVE_CHOOSE)
        ?.status
    ).toBe("complete");
  });

  it("refuses a second route, missing aircraft, and invalid destinations", () => {
    const save = unwrapAction(openFirstRoute(createSave(), DESTINATION_ID)).save;
    expect(openFirstRoute(save, DESTINATION_ID)).toEqual({
      ok: false,
      message: "The first scheduled route is already open."
    });

    const noAircraft: SaveGame = { ...createSave(), aircraft: [] };
    expect(openFirstRoute(noAircraft, DESTINATION_ID)).toEqual({
      ok: false,
      message: "No aircraft is available to open a route."
    });

    const invalid = openFirstRoute(createSave(), "airport:missing" as AirportId);
    expect(invalid.ok).toBe(false);
    if (invalid.ok) return;
    expect(invalid.message).toContain("Destination airport must exist");
  });

  it("builds and activates the first daily round trip", () => {
    const opened = unwrapAction(openFirstRoute(createSave(), DESTINATION_ID)).save;
    const withRoute = unwrapAction(claimObjective(opened, OBJECTIVE_CHOOSE)).save;

    const result = buildFirstSchedule(withRoute, ROUTE_ID, "08:00", 35);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.completedObjectiveIds).toEqual([OBJECTIVE_SCHEDULE]);
    expect(result.save.schedules[0]?.status).toBe("active");
    expect(result.save.schedules[0]?.flights.every((flight) => flight.status === "active")).toBe(
      true
    );
    expect(result.save.routes[0]?.status).toBe("active");
  });

  it("reports schedule validation and aircraft failures", () => {
    const withRoute = unwrapAction(openFirstRoute(createSave(), DESTINATION_ID)).save;
    const noAircraft: SaveGame = { ...withRoute, aircraft: [] };
    expect(buildFirstSchedule(noAircraft, ROUTE_ID, "08:00", 35)).toEqual({
      ok: false,
      message: "No aircraft is available to schedule."
    });
    expect(buildFirstSchedule(withRoute, "route:missing" as RouteId, "08:00", 35)).toMatchObject({
      ok: false,
      message: expect.stringContaining("Round trip route not found")
    });
    expect(buildFirstSchedule(withRoute, ROUTE_ID, "bad", 35)).toMatchObject({
      ok: false,
      message: expect.stringContaining("valid 24-hour")
    });
    expect(buildFirstSchedule(withRoute, ROUTE_ID, "08:00", 5)).toMatchObject({
      ok: false,
      message: expect.stringContaining("minimum required")
    });
  });

  it("records review actions and syncs provable state without faking progress", () => {
    const fresh = createSave();
    const finance = reviewFinance(fresh);
    expect(finance).toMatchObject({ ok: true, message: "Reviewed the finance ledger." });
    const maintenance = reviewMaintenance(fresh);
    expect(maintenance).toMatchObject({ ok: true, message: "Inspected aircraft condition." });

    const opened = unwrapAction(openFirstRoute(createSave(), DESTINATION_ID)).save;
    const restartedObjective: SaveGame = {
      ...opened,
      objectiveState: fresh.objectiveState,
      objectiveProgress: fresh.objectiveProgress,
      trackedObjectiveId: fresh.trackedObjectiveId,
      airline: {
        ...opened.airline,
        activeTrackedObjectiveId: fresh.airline.activeTrackedObjectiveId,
        objectiveProgressIds: fresh.airline.objectiveProgressIds
      }
    };
    const synced = syncObjectiveProgressFromState(restartedObjective);
    expect(
      synced.objectiveProgress.find((progress) => progress.objectiveId === OBJECTIVE_CHOOSE)
        ?.requirementProgress["select-eligible-founder-route"]
    ).toBe(1);

    const completed = completeReadyObjectives(synced);
    expect(completed.completedObjectiveIds).toEqual([OBJECTIVE_CHOOSE]);
    expect(
      completeReadyObjectives({
        ...synced,
        objectiveState: { ...synced.objectiveState, activeObjectiveIds: [OBJECTIVE_CHOOSE] },
        objectiveProgress: synced.objectiveProgress.map((progress) =>
          progress.objectiveId === OBJECTIVE_CHOOSE
            ? { ...progress, status: "complete" as const }
            : progress
        )
      }).completedObjectiveIds
    ).toEqual([]);
  });

  it("claims rewards, activates the next objective, and refuses invalid claims", () => {
    const withRoute = unwrapAction(openFirstRoute(createSave(), DESTINATION_ID)).save;
    const claimed = unwrapAction(claimObjective(withRoute, OBJECTIVE_CHOOSE));
    expect(claimed.completedObjectiveIds).toEqual([]);
    expect(
      claimed.save.objectiveProgress.find((progress) => progress.objectiveId === OBJECTIVE_SCHEDULE)
        ?.status
    ).toBe("active");
    expect(claimed.save.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_SCHEDULE);

    const incomplete = claimObjective(createSave(), OBJECTIVE_CHOOSE);
    expect(incomplete).toEqual({
      ok: false,
      message: "Objective requirements are not complete yet."
    });
    const missing = claimObjective(createSave(), "objective:missing" as ObjectiveId);
    expect(missing).toEqual({ ok: false, message: "Objective was not found in this save." });
  });

  it("marks one inbox message read and refuses missing messages", () => {
    const save = createSave();
    const target = save.inboxMessages[0];
    const other = save.inboxMessages[1];
    if (!target || !other) throw new Error("Expected starter inbox messages.");

    const result = unwrapAction(markInboxMessageRead(save, target.id));

    expect(result.message).toBe(`Read inbox message: ${target.subject}.`);
    expect(result.completedObjectiveIds).toEqual([]);
    expect(result.save.inboxMessages[0]?.read).toBe(true);
    expect(result.save.inboxMessages[1]?.read).toBe(false);
    expect(result.save.inboxState.unreadMessageIds).toEqual([other.id]);
    expect(save.inboxMessages[0]?.read).toBe(false);

    const alreadyRead = unwrapAction(markInboxMessageRead(result.save, target.id));
    expect(alreadyRead.save.inboxMessages[0]?.read).toBe(true);
    expect(markInboxMessageRead(save, "message:missing" as never)).toEqual({
      ok: false,
      message: "The selected inbox message was not found."
    });
  });
});

describe("pause, resume, and live operations ticks", () => {
  it("pauses and resumes with real game-core rules", () => {
    const save = createSave();
    const paused = pauseGame(save);
    expect(paused).toBe(save);

    const running = { ...save, simulationConfig: { ...save.simulationConfig, paused: false } };
    const pausedAgain = pauseGame(running);
    expect(pausedAgain.simulationConfig.paused).toBe(true);

    const resumed = resumeGame(running, NOW);
    expect(resumed).toEqual({ ok: true, save: running });
    const invalid = resumeGame(save, "not-a-timestamp");
    expect(invalid).toEqual({
      ok: false,
      message: expect.stringContaining("must be an ISO 8601 timestamp")
    });
  });

  it("blocks resume while a completed objective reward waits to be claimed", () => {
    const withRoute = unwrapAction(openFirstRoute(createSave(), DESTINATION_ID)).save;

    expect(resumeGame(withRoute, NOW)).toEqual({
      ok: false,
      message: "Claim the completed objective reward before resuming the clock."
    });
  });

  it("runs one operating day, persists a report, advances objectives, and pauses on completion", () => {
    const save = advanceToRunObjective();
    expect(save.simulationConfig.paused).toBe(true);
    const resume = resumeGame(save, NOW);
    if (!resume.ok) throw new Error(resume.message);

    const tick = advanceOperationsTick(resume.save, "2026-05-04T09:01:00.000Z", 42);

    expect(tick.ok).toBe(true);
    if (!tick.ok) return;
    expect(tick.daysSimulated).toBe(1);
    expect(tick.reports).toHaveLength(1);
    expect(tick.reports[0]?.date).toBe("2026-05-04");
    expect(tick.catchUpReport).toMatchObject({
      daysSimulated: 1,
      period: { startDate: "2026-05-04", endDate: "2026-05-04" },
      stop: null
    });
    expect(tick.changed).toBe(true);
    expect(tick.completedObjectiveIds).toEqual([OBJECTIVE_RUN]);
    expect(tick.save.simulationConfig.paused).toBe(true);
    expect(tick.save.reports).toHaveLength(1);
    expect(tick.save.currentGameTime).toBe("2026-05-05T08:00:00.000Z");
    expect(tick.messages).toEqual(
      expect.arrayContaining([
        "1 operating day simulated.",
        expect.stringContaining("Objective complete: Run the First Operating Period")
      ])
    );
    expect(
      tick.save.objectiveProgress.find((progress) => progress.objectiveId === OBJECTIVE_RUN)?.status
    ).toBe("complete");
  });

  it("reviews the persisted first report after claiming the run objective", () => {
    const save = advanceToRunObjective();
    const resume = resumeGame(save, NOW);
    if (!resume.ok) throw new Error(resume.message);
    const tick = advanceOperationsTick(resume.save, "2026-05-04T09:01:00.000Z", 42);
    if (!tick.ok) throw new Error(tick.message);
    const afterClaim = unwrapAction(claimObjective(tick.save, OBJECTIVE_RUN)).save;
    const report = afterClaim.reports[0];
    if (!report) throw new Error("Expected a persisted report.");

    const reviewed = reviewOperationsReport(afterClaim, report.id);

    expect(reviewed.ok).toBe(true);
    if (!reviewed.ok) return;
    expect(reviewed.completedObjectiveIds).toEqual([OBJECTIVE_REVIEW]);
    expect(reviewOperationsReport(afterClaim, "report:missing")).toEqual({
      ok: false,
      message: "The selected operations report was not found."
    });
  });

  it("does nothing when paused or before one game day has elapsed", () => {
    const save = createSave();
    const pausedTick = advanceOperationsTick(save, "2026-05-05T08:00:00.000Z", 7);
    expect(pausedTick).toMatchObject({
      ok: true,
      changed: false,
      daysSimulated: 0,
      reports: [],
      catchUpReport: null
    });

    const running = { ...save, simulationConfig: { ...save.simulationConfig, paused: false } };
    const tooSoon = advanceOperationsTick(running, "2026-05-04T08:01:00.000Z", 7);
    expect(tooSoon).toMatchObject({
      ok: true,
      changed: false,
      daysSimulated: 0,
      reports: [],
      catchUpReport: null
    });
  });

  it("fails for manual paces and invalid clocks", () => {
    const manual = createSave({ simulationPaceId: "manual" });
    const runningManual: SaveGame = {
      ...manual,
      simulationConfig: { ...manual.simulationConfig, paused: false }
    };
    expect(advanceOperationsTick(runningManual, "2026-05-05T08:00:00.000Z", 7)).toEqual({
      ok: false,
      message: "The Manual pace does not run automatic operations."
    });

    const brokenClock: SaveGame = {
      ...runningManual,
      simulationPace: createSave().simulationPace,
      lastSimulatedAt: "not-a-date"
    };
    expect(advanceOperationsTick(brokenClock, NOW, 7)).toEqual({
      ok: false,
      message: expect.stringContaining("lastSimulatedAt")
    });
  });

  it("pauses and explains a blocking safety stop", () => {
    const save = advanceToRunObjective();
    const resume = resumeGame(save, NOW);
    if (!resume.ok) throw new Error(resume.message);
    const grounded: SaveGame = {
      ...resume.save,
      aircraft: resume.save.aircraft.map((aircraft) => ({
        ...aircraft,
        maintenanceStatus: "grounded" as const
      }))
    };

    const tick = advanceOperationsTick(grounded, "2026-05-04T09:01:00.000Z", 42);

    expect(tick.ok).toBe(true);
    if (!tick.ok) return;
    expect(tick.stoppedEarly).toBe(true);
    expect(tick.stopReason).toBe("aircraft-grounded");
    expect(tick.catchUpReport?.stop).toMatchObject({
      reason: "aircraft-grounded",
      stoppedOnDate: "2026-05-04"
    });
    expect(tick.save.simulationConfig.paused).toBe(true);
    expect(tick.messages).toEqual(
      expect.arrayContaining([expect.stringContaining("catch-up stopped")])
    );
  });

  it("returns a failure when objective progress cannot be applied to an inconsistent save", () => {
    const save = advanceToRunObjective();
    const resume = resumeGame(save, NOW);
    if (!resume.ok) throw new Error(resume.message);
    const broken: SaveGame = {
      ...resume.save,
      objectiveState: {
        ...resume.save.objectiveState,
        activeObjectiveIds: [
          ...resume.save.objectiveState.activeObjectiveIds,
          "objective:missing" as ObjectiveId
        ]
      }
    };

    const tick = advanceOperationsTick(broken, "2026-05-04T09:01:00.000Z", 42);

    expect(tick).toEqual({
      ok: false,
      message: "Objective progress could not be updated (objective-not-found)."
    });
  });
});

describe("airline call sign", () => {
  it("saves the chosen call sign in radio capitals", () => {
    expect(createSave({ callsign: "  Meadowlark " }).airline.callsign).toBe("MEADOWLARK");
  });

  it("falls back to the airline name when left blank", () => {
    expect(createSave({ callsign: "   " }).airline.callsign).toBe(createSave().airline.callsign);
  });
});
