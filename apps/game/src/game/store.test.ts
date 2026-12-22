import { describe, expect, it } from "vitest";

import {
  createInMemorySaveRepository,
  type AircraftTypeId,
  type AirportId,
  type SaveGame,
  type SaveId,
  type SaveLoadResult,
  type SaveRepository
} from "@airline-career-sim/shared";

import { createGameStore } from "./store";

const NOW = "2026-05-04T08:00:00.000Z";
const STARTER_AIRCRAFT_ID = "aircraft-type:aster-a8-courier" as AircraftTypeId;
const HOME_ID = "airport:kccy" as AirportId;
const DESTINATION_ID = "airport:kmcw" as AirportId;
const ROUTE_ID = "route:kccy-kmcw";
const OBJECTIVE_CHOOSE = "objective:choose-first-route";
const OBJECTIVE_RUN = "objective:run-first-operating-period";
const OBJECTIVE_REVIEW = "objective:review-first-report";
const OBJECTIVE_REPEATABLE = "objective:make-it-repeatable";

const newCareerInput = {
  airlineName: "Cedar Valley Air",
  founderName: "Jordan Vale",
  starterAirportId: HOME_ID,
  starterAircraftTypeId: STARTER_AIRCRAFT_ID,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const
};

const plusMinutes = (iso: string, minutes: number): string =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

describe("game store", () => {
  it("creates, saves, lists, and reloads a career through the repository", async () => {
    const repository = createInMemorySaveRepository();
    let now = NOW;
    const store = createGameStore({ repository, now: () => now, seed: 7 });
    const listener = () => undefined;
    const unsubscribe = store.subscribe(listener);

    await store.init();
    expect(store.getState().saves).toEqual([]);

    const created = await store.createCareer(newCareerInput);
    expect(created).toBe(true);
    expect(store.getState().screen).toBe("game");
    expect(store.getState().save?.simulationConfig.paused).toBe(true);
    expect(store.getState().events[0]).toContain("Career founded");

    const duplicate = await store.createCareer(newCareerInput);
    expect(duplicate).toBe(false);
    expect(store.getState().error).toContain("already exists");
    store.clearError();
    expect(store.getState().error).toBeNull();

    const invalid = await store.createCareer({ ...newCareerInput, airlineName: " " });
    expect(invalid).toBe(false);
    expect(store.getState().error).toBe("Airline name is required.");
    store.clearError();

    const saveId = store.getState().save?.id;
    if (!saveId) throw new Error("Expected created save.");
    await store.leaveToTitle();
    expect(store.getState().screen).toBe("start");
    expect(store.getState().save).toBeNull();
    expect(store.getState().saves.map((meta) => meta.id)).toContain(saveId);

    now = plusMinutes(NOW, 12);
    const continued = await store.continueCareer(saveId);
    expect(continued).toBe(true);
    expect(store.getState().screen).toBe("game");
    expect(store.getState().save?.airline.name).toBe("Cedar Valley Air");
    unsubscribe();
  });

  it("drives the act-one objective loop through real player actions and live days", async () => {
    const repository = createInMemorySaveRepository();
    let now = NOW;
    const store = createGameStore({ repository, now: () => now, seed: 11 });
    await store.createCareer(newCareerInput);
    const saveId = store.getState().save?.id;
    if (!saveId) throw new Error("Expected created save.");

    await store.select({ kind: "airport", airportId: DESTINATION_ID });
    expect(store.getState().selection).toEqual({
      kind: "airport",
      airportId: DESTINATION_ID
    });
    expect(await store.openFirstRoute(DESTINATION_ID)).toBe(true);
    expect(store.getState().events.join(" ")).toContain(
      "Objective complete: Choose the First Route"
    );
    expect(store.getState().save?.simulationConfig.paused).toBe(true);

    await store.resume();
    expect(store.getState().error).toContain("Claim the completed objective");
    store.clearError();
    expect(await store.claimObjective()).toBe(true);
    expect(store.getState().save?.objectiveState.trackedObjectiveId).toBe(
      "objective:build-first-schedule"
    );

    await store.resume();
    expect(store.getState().save?.simulationConfig.paused).toBe(false);
    expect(store.getState().events.join(" ")).toContain("Simulation resumed");
    await store.pause();
    expect(store.getState().save?.simulationConfig.paused).toBe(true);
    expect(store.getState().events.join(" ")).toContain("Simulation paused");
    await store.resume();
    expect(store.getState().save?.simulationConfig.paused).toBe(false);

    await store.select({ kind: "route", routeId: ROUTE_ID as never });
    expect(await store.buildFirstSchedule(ROUTE_ID as never, "08:00", 35)).toBe(true);
    expect(store.getState().events.join(" ")).toContain(
      "Objective complete: Build the First Schedule"
    );
    expect(await store.claimObjective()).toBe(true);

    await store.setMode("schedule");
    expect(store.getState().mode).toBe("schedule");
    await store.setMode("finance");
    expect(store.getState().mode).toBe("finance");
    await store.setMode("reports");
    expect(store.getState().mode).toBe("reports");
    await store.setMode("fleet");
    expect(store.getState().mode).toBe("fleet");
    await store.setMode("inbox");
    expect(store.getState().mode).toBe("inbox");
    await store.setMode("map");
    await store.select({
      kind: "aircraft",
      aircraftId: store.getState().save?.aircraft[0]?.id as never
    });
    expect(store.getState().events.join(" ")).toContain("Inspected aircraft condition");
    await store.select(null);
    expect(store.getState().selection).toBeNull();

    await store.resume();
    now = plusMinutes(NOW, 61);
    await store.tick();
    const afterDay = store.getState().save;
    if (!afterDay) throw new Error("Expected save after operating day.");
    expect(afterDay.currentGameTime).toBe("2026-05-05T08:00:00.000Z");
    expect(afterDay.reports).toHaveLength(1);
    expect(store.getState().catchUpReports).toHaveLength(1);
    expect(store.getState().catchUpReports[0]).toMatchObject({
      daysSimulated: 1,
      period: { startDate: "2026-05-04", endDate: "2026-05-04" }
    });
    expect(afterDay.simulationConfig.paused).toBe(true);
    expect(
      afterDay.objectiveProgress.find((progress) => progress.objectiveId === OBJECTIVE_RUN)?.status
    ).toBe("complete");
    expect(store.getState().events.join(" ")).toContain(
      "Objective complete: Run the First Operating Period"
    );

    expect(await store.claimObjective(OBJECTIVE_RUN as never)).toBe(true);
    const report = afterDay.reports[0];
    if (!report) throw new Error("Expected persisted report.");
    expect(await store.reviewReport(report.id)).toBe(true);
    expect(store.getState().events.join(" ")).toContain(
      "Objective complete: Review the First Report"
    );
    expect(await store.claimObjective()).toBe(true);
    expect(store.getState().save?.objectiveState.trackedObjectiveId).toBe(OBJECTIVE_REPEATABLE);

    await store.setMode("finance");
    expect(store.getState().events.join(" ")).toContain("Reviewed the finance ledger");

    await store.leaveToTitle();
    const stored = await repository.getById(saveId);
    expect(stored.ok).toBe(true);
    if (stored.ok) {
      expect(stored.value.reports).toHaveLength(1);
      expect(stored.value.objectiveState.completedObjectiveIds).toEqual(
        expect.arrayContaining([OBJECTIVE_CHOOSE, OBJECTIVE_RUN, OBJECTIVE_REVIEW])
      );
    }
  });

  it("exposes a loading state while continuing a saved career and clears it after load", async () => {
    const repository = createInMemorySaveRepository();
    const seedStore = createGameStore({ repository, now: () => NOW, seed: 5 });
    await seedStore.createCareer(newCareerInput);
    const saveId = seedStore.getState().save?.id;
    if (!saveId) throw new Error("Expected created save.");
    const stored = await repository.getById(saveId);
    if (!stored.ok) throw new Error("Expected stored save.");

    let resolveLoad: (value: SaveLoadResult) => void = () => undefined;
    const pending = new Promise<SaveLoadResult>((resolve) => {
      resolveLoad = resolve;
    });
    const store = createGameStore({
      repository: {
        ...repository,
        getById: () => pending
      },
      now: () => NOW,
      seed: 5
    });
    await store.init();

    const continuing = store.continueCareer(saveId);
    expect(store.getState().screen).toBe("game");
    expect(store.getState().loading).toBe(true);
    expect(store.getState().save).toBeNull();

    resolveLoad(stored);
    expect(await continuing).toBe(true);
    expect(store.getState().loading).toBe(false);
    expect(store.getState().save?.airline.name).toBe("Cedar Valley Air");
    expect(store.getState().events[0]).toContain("Loaded Cedar Valley Air");
  });

  it("runs catch-up when continuing a running save and pauses on exit", async () => {
    const repository = createInMemorySaveRepository();
    const seedStore = createGameStore({ repository, now: () => NOW, seed: 3 });
    await seedStore.createCareer(newCareerInput);
    const save = seedStore.getState().save;
    if (!save) throw new Error("Expected created save.");
    const running: SaveGame = {
      ...save,
      lastSimulatedAt: NOW,
      simulationConfig: { ...save.simulationConfig, paused: false },
      simulationPace: {
        ...save.simulationPace,
        id: "fast",
        displayName: "Fast",
        realMinutesPerGameDay: 30
      }
    };
    await repository.replace(running);

    const resumedStore = createGameStore({
      repository,
      now: () => plusMinutes(NOW, 61),
      seed: 5
    });
    await resumedStore.init();
    expect(await resumedStore.continueCareer(save.id)).toBe(true);
    expect(resumedStore.getState().save?.currentGameTime).toBe("2026-05-06T08:00:00.000Z");
    expect(resumedStore.getState().catchUpReports).toHaveLength(1);
    expect(resumedStore.getState().catchUpReports[0]?.daysSimulated).toBe(2);

    await resumedStore.leaveToTitle();
    expect(resumedStore.getState().catchUpReports).toEqual([]);
    const stored = await repository.getById(save.id);
    expect(stored.ok).toBe(true);
    if (stored.ok) expect(stored.value.simulationConfig.paused).toBe(true);
  });

  it("reports storage failures and missing saves", async () => {
    const base = createInMemorySaveRepository();
    const failingRepository: SaveRepository = {
      create: async () => ({ ok: false, error: "duplicate-id" }),
      getById: async () => ({ ok: false, error: "not-found" }),
      list: async () => {
        throw new Error("database blocked");
      },
      replace: async () => ({ ok: false, error: "not-found" }),
      delete: async () => ({ ok: true })
    };
    const store = createGameStore({ repository: failingRepository, now: () => NOW });
    await store.init();
    expect(store.getState().error).toContain("database blocked");

    const createStore = createGameStore({ repository: failingRepository, now: () => NOW });
    expect(await createStore.createCareer(newCareerInput)).toBe(false);
    expect(createStore.getState().error).toContain("already exists");

    expect(await store.continueCareer("save:missing" as SaveId)).toBe(false);
    expect(store.getState().loading).toBe(false);
    expect(store.getState().screen).toBe("start");
    expect(store.getState().error).toContain("database blocked");

    const workingStore = createGameStore({ repository: base, now: () => NOW });
    await workingStore.createCareer(newCareerInput);
    const save = workingStore.getState().save;
    if (!save) throw new Error("Expected save.");
    const failingReplace: SaveRepository = {
      ...base,
      replace: async () => {
        throw new Error("disk full");
      }
    };
    const second = createGameStore({ repository: failingReplace, now: () => NOW });
    await second.init();
    await second.continueCareer(save.id);
    await second.resume();
    expect(second.getState().error).toContain("disk full");

    const conflictReplace: SaveRepository = {
      ...base,
      replace: async () => ({ ok: false, error: "revision-conflict" })
    };
    const third = createGameStore({ repository: conflictReplace, now: () => NOW });
    await third.init();
    await third.continueCareer(save.id);
    await third.resume();
    expect(third.getState().error).toContain("could not be saved to browser storage");
  });

  it("handles empty and invalid interactions safely", async () => {
    const repository = createInMemorySaveRepository();
    const store = createGameStore({ repository, now: () => NOW });
    await store.init();
    expect(await store.claimObjective()).toBe(false);
    expect(await store.openFirstRoute(DESTINATION_ID)).toBe(false);
    expect(await store.buildFirstSchedule(ROUTE_ID as never, "08:00", 35)).toBe(false);
    expect(await store.reviewReport("report:missing")).toBe(false);
    await store.pause();
    await store.resume();
    await store.tick();
    await store.select({ kind: "aircraft", aircraftId: "aircraft:missing" as never });
    await store.setMode("finance");
    expect(store.getState().screen).toBe("start");

    await store.createCareer(newCareerInput);
    expect(await store.claimObjective()).toBe(false);
    expect(store.getState().error).toBe("No completed objective reward is waiting to be claimed.");
    expect(await store.openFirstRoute(DESTINATION_ID)).toBe(true);
    expect(await store.reviewReport("report:missing")).toBe(false);
    expect(store.getState().error).toBe("The selected operations report was not found.");
    expect(await store.openFirstRoute(DESTINATION_ID)).toBe(false);
    expect(store.getState().error).toBe("The first scheduled route is already open.");
  });

  it("persists inbox message read state like other store actions", async () => {
    const repository = createInMemorySaveRepository();
    const store = createGameStore({ repository, now: () => NOW });
    await store.createCareer(newCareerInput);
    const save = store.getState().save;
    if (!save) throw new Error("Expected save.");
    const target = save.inboxMessages[0];
    const other = save.inboxMessages[1];
    if (!target || !other) throw new Error("Expected starter inbox messages.");

    expect(await store.markInboxMessageRead(target.id)).toBe(true);
    const state = store.getState();
    expect(state.save?.inboxMessages[0]?.read).toBe(true);
    expect(state.save?.inboxState.unreadMessageIds).toEqual([other.id]);
    expect(state.events.join(" ")).toContain(`Read inbox message: ${target.subject}.`);
    const stored = await repository.getById(save.id);
    expect(stored.ok).toBe(true);
    if (stored.ok) {
      expect(stored.value.inboxMessages[0]?.read).toBe(true);
      expect(stored.value.inboxState.unreadMessageIds).toEqual([other.id]);
    }

    const revisionAfterRead = store.getState().revision;
    expect(await store.markInboxMessageRead(target.id)).toBe(true);
    expect(store.getState().revision).toBe(revisionAfterRead);
    expect(await store.markInboxMessageRead("message:missing" as never)).toBe(false);
    expect(store.getState().error).toBe("The selected inbox message was not found.");
  });

  it("blocks resume when paused objective completion awaits claim and handles duplicate claim errors", async () => {
    const repository = createInMemorySaveRepository();
    const store = createGameStore({ repository, now: () => NOW });
    await store.createCareer(newCareerInput);
    expect(await store.openFirstRoute(DESTINATION_ID)).toBe(true);
    const waiting = store.getState().save;
    if (!waiting) throw new Error("Expected save.");
    await store.resume();
    expect(store.getState().save?.simulationConfig.paused).toBe(true);
    expect(store.getState().error).toContain("Claim the completed objective reward");
    store.clearError();
    expect(await store.claimObjective("objective:build-first-schedule" as never)).toBe(false);
    expect(store.getState().error).toBe("Objective requirements are not complete yet.");
  });
});
