import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";

import {
  createInMemorySaveRepository,
  createSaveEnvelope,
  openSaveEnvelope,
  saveGameSchema,
  type AircraftTypeId,
  type AirportId,
  type ObjectiveId,
  type SaveGame,
  type SaveId,
  type SaveRepository
} from "@airline-career-sim/shared";

import {
  advanceOperationsTick,
  buildFirstSchedule,
  claimObjective,
  createCareerSave,
  openFirstRoute,
  resumeGame
} from "./actions";
import { createBrowserSaveRepository } from "./browserRepository";
import { createGameStore } from "./store";

const NOW = "2026-05-04T08:00:00.000Z";
const STARTER_AIRCRAFT_ID = "aircraft-type:aster-a8-courier" as AircraftTypeId;
const HOME_ID = "airport:kccy" as AirportId;
const DESTINATION_ID = "airport:kmcw" as AirportId;
const ROUTE_ID = "route:kccy-kmcw";
const OBJECTIVE_CHOOSE = "objective:choose-first-route" as ObjectiveId;
const OBJECTIVE_SCHEDULE = "objective:build-first-schedule" as ObjectiveId;
const OBJECTIVE_RUN = "objective:run-first-operating-period" as ObjectiveId;
const OBJECTIVE_REVIEW = "objective:review-first-report" as ObjectiveId;

const newCareerInput = {
  airlineName: "Cedar Valley Air",
  founderName: "Jordan Vale",
  starterAirportId: HOME_ID,
  starterAircraftTypeId: STARTER_AIRCRAFT_ID,
  simulationPaceId: "fast" as const,
  difficulty: "standard" as const
};

const plusMinutes = (iso: string, minutes: number): string =>
  new Date(Date.parse(iso) + minutes * 60_000).toISOString();

const unwrapAction = <T extends { ok: true } | { ok: false; message: string }>(
  result: T
): Extract<T, { ok: true }> => {
  if (!result.ok) throw new Error(result.message);
  return result as Extract<T, { ok: true }>;
};

const createScheduledCareer = (): SaveGame => {
  const created = createCareerSave(newCareerInput, NOW);
  if (!created.ok) throw new Error(created.message);
  const opened = unwrapAction(openFirstRoute(created.save, DESTINATION_ID)).save;
  const claimedOne = unwrapAction(claimObjective(opened, OBJECTIVE_CHOOSE)).save;
  const scheduled = unwrapAction(
    buildFirstSchedule(claimedOne, ROUTE_ID as never, "08:00", 35)
  ).save;
  return unwrapAction(claimObjective(scheduled, OBJECTIVE_SCHEDULE)).save;
};

const originalIndexedDb = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");

afterEach(() => {
  if (originalIndexedDb) {
    Object.defineProperty(globalThis, "indexedDB", originalIndexedDb);
  } else {
    Reflect.deleteProperty(globalThis, "indexedDB");
  }
});

describe("save persistence integrity", () => {
  it("round-trips two real operating days with fractional condition wear through save envelopes", () => {
    const saveBeforeDayOne = createScheduledCareer();
    const initialCondition = saveBeforeDayOne.aircraft[0]?.condition;
    if (initialCondition === undefined) throw new Error("Expected starter aircraft.");

    let chosenSeed = -1;
    let dayOneSave: SaveGame | null = null;
    let dayTwoSave: SaveGame | null = null;
    const dayOneDue = plusMinutes(NOW, 31);
    const dayTwoDue = plusMinutes(dayOneDue, 31);

    for (let seed = 1; seed <= 100; seed += 1) {
      const resumedOne = resumeGame(saveBeforeDayOne, NOW);
      if (!resumedOne.ok) throw new Error(resumedOne.message);
      const tickOne = advanceOperationsTick(resumedOne.save, dayOneDue, seed);
      if (!tickOne.ok || tickOne.daysSimulated < 1) continue;
      const reportOne = tickOne.save.reports[0];
      if (!reportOne || reportOne.aircraftConditionChanges.length === 0) continue;

      const claimedRun = claimObjective(tickOne.save, OBJECTIVE_RUN);
      if (!claimedRun.ok) continue;
      const resumedTwo = resumeGame(claimedRun.save, dayOneDue);
      if (!resumedTwo.ok) continue;
      const tickTwo = advanceOperationsTick(resumedTwo.save, dayTwoDue, seed);
      if (!tickTwo.ok) continue;
      const reportTwo = tickTwo.save.reports[1];
      if (!reportTwo || reportTwo.aircraftConditionChanges.length === 0) continue;

      chosenSeed = seed;
      dayOneSave = tickOne.save;
      dayTwoSave = tickTwo.save;
      break;
    }

    expect(chosenSeed).toBeGreaterThan(0);
    if (!dayOneSave || !dayTwoSave) throw new Error("Expected two operated days.");

    const dayOneCondition = dayOneSave.aircraft[0]?.condition;
    if (dayOneCondition === undefined) throw new Error("Expected aircraft after day one.");
    expect(dayOneCondition).toBeLessThan(initialCondition);
    expect(dayOneCondition).toBeGreaterThanOrEqual(0);
    expect(Number.isInteger(dayOneCondition)).toBe(false);

    const dayOneChange = dayOneSave.reports[0]?.aircraftConditionChanges[0];
    expect(dayOneChange?.conditionBefore).toBe(initialCondition);
    expect(dayOneChange?.conditionAfter).toBe(dayOneCondition);
    expect(dayOneChange?.conditionAfter).toBeLessThan(dayOneChange?.conditionBefore ?? 0);
    expect(Number.isInteger(dayOneChange?.conditionAfter)).toBe(false);

    const envelopeOne = createSaveEnvelope(dayOneSave, { savedAt: dayOneDue, revision: 2 });
    const openedOne = openSaveEnvelope(JSON.stringify(envelopeOne));
    expect(openedOne.game.aircraft[0]?.condition).toBe(dayOneCondition);
    expect(openedOne.game.reports[0]?.aircraftConditionChanges[0]?.conditionAfter).toBe(
      dayOneCondition
    );

    const dayTwoCondition = dayTwoSave.aircraft[0]?.condition;
    expect(dayTwoCondition).toBeLessThan(dayOneCondition);
    expect(Number.isInteger(dayTwoCondition)).toBe(false);
    const dayTwoChange = dayTwoSave.reports[1]?.aircraftConditionChanges[0];
    expect(dayTwoChange?.conditionBefore).toBe(dayOneCondition);
    expect(dayTwoChange?.conditionAfter).toBe(dayTwoCondition);
    expect(Number.isInteger(dayTwoChange?.conditionBefore)).toBe(false);

    const envelopeTwo = createSaveEnvelope(dayTwoSave, { savedAt: dayTwoDue, revision: 3 });
    const openedTwo = openSaveEnvelope(JSON.stringify(envelopeTwo));
    expect(openedTwo.game.reports[1]?.aircraftConditionChanges[0]?.conditionBefore).toBe(
      dayOneCondition
    );
    expect(openedTwo.game.reports[1]?.aircraftConditionChanges[0]?.conditionAfter).toBe(
      dayTwoCondition
    );
    expect(saveGameSchema.parse(dayTwoSave).reports).toHaveLength(2);
  });

  it("persists several days, multiple days at once, objective claims, and reload through IndexedDB", async () => {
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: new IDBFactory()
    });
    const repository = createBrowserSaveRepository();
    let nowIso = NOW;
    const store = createGameStore({ repository, now: () => nowIso, seed: 42 });
    await store.init();
    expect(await store.createCareer(newCareerInput)).toBe(true);
    const saveId = store.getState().save?.id;
    if (!saveId) throw new Error("Expected created save.");

    expect(await store.openFirstRoute(DESTINATION_ID)).toBe(true);
    expect(await store.claimObjective()).toBe(true);
    expect(await store.buildFirstSchedule(ROUTE_ID as never, "08:00", 35)).toBe(true);
    expect(await store.claimObjective()).toBe(true);
    await store.resume();
    nowIso = plusMinutes(NOW, 65);
    await store.tick();

    expect(store.getState().error).toBeNull();
    expect(store.getState().unsavedChanges).toBe(false);
    const afterTwoDays = store.getState().save;
    if (!afterTwoDays) throw new Error("Expected save after two days.");
    expect(afterTwoDays.reports).toHaveLength(2);
    expect(afterTwoDays.simulationConfig.paused).toBe(true);
    expect(await repository.getById(saveId)).toMatchObject({ ok: true });

    expect(await store.claimObjective()).toBe(true);
    const firstReport = afterTwoDays.reports[0];
    if (!firstReport) throw new Error("Expected stored report.");
    expect(await store.reviewReport(firstReport.id)).toBe(true);
    expect(await store.claimObjective()).toBe(true);
    await store.resume();

    nowIso = plusMinutes(NOW, 160);
    await store.tick();
    expect(store.getState().error).toBeNull();
    expect(store.getState().unsavedChanges).toBe(false);
    const afterSeveralDays = store.getState().save;
    if (!afterSeveralDays) throw new Error("Expected save after several days.");
    expect(afterSeveralDays.reports).toHaveLength(5);
    expect(() => saveGameSchema.parse(afterSeveralDays)).not.toThrow();
    const persisted = await repository.getById(saveId);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.reports).toHaveLength(5);
      expect(persisted.value.financeState.currentCash).toBe(
        afterSeveralDays.financeState.currentCash
      );
      expect(persisted.value.objectiveState.completedObjectiveIds).toEqual(
        afterSeveralDays.objectiveState.completedObjectiveIds
      );
    }

    const beforeLeave = store.getState().save;
    if (!beforeLeave) throw new Error("Expected save before leaving.");
    await store.leaveToTitle();
    expect(store.getState().screen).toBe("start");

    const reloadedStore = createGameStore({ repository, now: () => nowIso, seed: 42 });
    await reloadedStore.init();
    expect(await reloadedStore.continueCareer(saveId)).toBe(true);
    expect(reloadedStore.getState().error).toBeNull();
    const restored = reloadedStore.getState().save;
    if (!restored) throw new Error("Expected restored save.");
    expect(restored.reports).toHaveLength(5);
    expect(restored.currentGameTime).toBe(beforeLeave.currentGameTime);
    expect(restored.financeState.currentCash).toBe(beforeLeave.financeState.currentCash);
    expect(restored.objectiveState.completedObjectiveIds).toEqual(
      beforeLeave.objectiveState.completedObjectiveIds
    );
    expect(restored.objectiveState.completedObjectiveIds).toEqual(
      expect.arrayContaining([
        OBJECTIVE_CHOOSE,
        OBJECTIVE_SCHEDULE,
        OBJECTIVE_RUN,
        OBJECTIVE_REVIEW
      ])
    );
    expect(() => saveGameSchema.parse(restored)).not.toThrow();
  });

  it("keeps failed saves visible, blocks silent navigation, and retries cleanly", async () => {
    const base = createInMemorySaveRepository();
    let failReplace = true;
    const flakyRepository: SaveRepository = {
      async create(save) {
        return base.create(save);
      },
      async getById(id) {
        return base.getById(id);
      },
      async list() {
        return base.list();
      },
      async replace(save, revision) {
        if (failReplace) return { ok: false, error: "revision-conflict" };
        return base.replace(save, revision);
      },
      async delete(id) {
        return base.delete(id);
      }
    };
    const store = createGameStore({ repository: flakyRepository, now: () => NOW });
    await store.init();
    expect(await store.createCareer(newCareerInput)).toBe(true);
    const saveId = store.getState().save?.id;
    if (!saveId) throw new Error("Expected created save.");

    expect(await store.openFirstRoute(DESTINATION_ID)).toBe(false);
    expect(store.getState().unsavedChanges).toBe(true);
    expect(store.getState().error).toContain("could not be saved");
    expect(store.getState().save?.routes).toHaveLength(1);

    await store.leaveToTitle();
    expect(store.getState().screen).toBe("game");
    expect(store.getState().unsavedChanges).toBe(true);
    expect(store.getState().error).toContain("could not be saved");
    expect(store.getState().save?.routes).toHaveLength(1);

    failReplace = false;
    expect(await store.retrySave()).toBe(true);
    expect(store.getState().unsavedChanges).toBe(false);
    expect(store.getState().error).toBeNull();
    await store.leaveToTitle();
    expect(store.getState().screen).toBe("start");

    const stored = await base.getById(saveId as SaveId);
    expect(stored.ok).toBe(true);
    if (stored.ok) {
      expect(stored.value.routes).toHaveLength(1);
    }
  });

  it("round-trips a chosen livery through the save envelope and keeps old saves loadable", () => {
    const created = createCareerSave(
      { ...newCareerInput, livery: { colorId: "violet", emblemId: "cedar" } },
      NOW
    );
    if (!created.ok) throw new Error(created.message);
    expect(created.save.airline.livery).toEqual({ colorId: "violet", emblemId: "cedar" });

    const envelope = createSaveEnvelope(created.save, { savedAt: NOW, revision: 2 });
    const reopened = openSaveEnvelope(JSON.stringify(envelope));
    expect(reopened.game.airline.livery).toEqual({ colorId: "violet", emblemId: "cedar" });

    const oldSave: SaveGame = {
      ...created.save,
      airline: { ...created.save.airline }
    };
    delete oldSave.airline.livery;
    const oldEnvelope = createSaveEnvelope(oldSave, { savedAt: NOW, revision: 1 });
    const oldReopened = openSaveEnvelope(JSON.stringify(oldEnvelope));
    expect(oldReopened.game.airline.livery).toBeUndefined();
    expect(oldReopened.game.airline.name).toBe("Cedar Valley Air");
  });
});
