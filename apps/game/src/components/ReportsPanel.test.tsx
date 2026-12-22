// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { applyObjectiveUnlocks } from "@airline-career-sim/game-core";
import {
  createInMemorySaveRepository,
  type AircraftTypeId,
  type AirportId,
  type ObjectiveId,
  type SaveGame
} from "@airline-career-sim/shared";

import { createGameStore, type GameStore } from "../game/store";
import { ReportsPanel } from "./WorkspacePanels";

const NOW = "2026-05-04T08:00:00.000Z";
const NEXT_DAY = "2026-05-04T09:01:00.000Z";
const input = {
  airlineName: "Cedar Valley Air",
  founderName: "Jordan Vale",
  starterAirportId: "airport:kccy" as AirportId,
  starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const
};

const unlockFeature = (save: SaveGame, objectiveId: ObjectiveId): SaveGame => {
  const objective = save.objectives.find((candidate) => candidate.id === objectiveId);
  if (!objective) throw new Error(`Missing objective ${objectiveId}.`);
  const unlocked = applyObjectiveUnlocks(save, objective);
  if (!unlocked.ok) throw new Error(`Could not apply unlocks for ${objectiveId}.`);
  return unlocked.value;
};

const reachRunObjective = async (repository = createInMemorySaveRepository()) => {
  const store = createGameStore({ repository, now: () => NOW, seed: 5 });
  await store.init();
  await store.createCareer(input);
  await store.openFirstRoute("airport:kmcw" as AirportId);
  await store.claimObjective();
  const afterClaim = store.getState().save;
  if (!afterClaim) throw new Error("Expected save after claim.");
  const routeId = afterClaim.routes[0]?.id;
  if (!routeId) throw new Error("Expected route.");
  await store.buildFirstSchedule(routeId, "08:00", 35);
  await store.claimObjective();
  const ready = store.getState().save;
  if (!ready) throw new Error("Expected save before running.");
  return { store, repository, ready };
};

const setupOperatingStore = async () => {
  const { store } = await reachRunObjective();
  await store.resume();
  await store.tick(NEXT_DAY);
  const save = store.getState().save;
  if (!save) throw new Error("Expected save after day.");
  return {
    store,
    save: unlockFeature(save, "objective:run-first-operating-period" as ObjectiveId)
  };
};

const mountPanel = async (save: SaveGame, store: GameStore) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(ReportsPanel, { save, store })));
  return { host, root };
};

const findButton = (host: HTMLElement, label: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find((button) => button.textContent === label);
  if (!found) throw new Error(`No "${label}" button.`);
  return found as HTMLButtonElement;
};

describe("operations reports workspace states", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows review failures in the panel and clears them with Dismiss", async () => {
    const { store, save } = await setupOperatingStore();
    const errorMessage = "Career progress could not be saved to browser storage.";
    const clearError = vi.fn();
    const failingStore: GameStore = {
      ...store,
      getState: () => ({ ...store.getState(), error: errorMessage }),
      reviewReport: async () => false,
      clearError
    };
    const { host, root } = await mountPanel(save, failingStore);

    await act(async () => findButton(host, "Mark report reviewed").click());

    const alert = host.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Report review failed");
    expect(alert?.textContent).toContain(errorMessage);

    await act(async () => findButton(host, "Dismiss").click());
    expect(host.querySelector('[role="alert"]')).toBeNull();
    expect(clearError).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });

  it("locks the review action while a review is being saved", async () => {
    const { store, save } = await setupOperatingStore();
    let resolveReview: (value: boolean) => void = () => undefined;
    const pending = new Promise<boolean>((resolve) => {
      resolveReview = resolve;
    });
    const pendingStore: GameStore = { ...store, reviewReport: () => pending };
    const { host, root } = await mountPanel(save, pendingStore);

    await act(async () => findButton(host, "Mark report reviewed").click());

    expect(findButton(host, "Saving review…").disabled).toBe(true);
    expect(host.querySelector('[role="alert"]')).toBeNull();

    await act(async () => resolveReview(true));
    expect(findButton(host, "Mark report reviewed").disabled).toBe(false);
    act(() => root.unmount());
  });

  it("renders the early-stop explanation from a real catch-up run", async () => {
    const { repository, ready } = await reachRunObjective();
    const reportsUnlocked = unlockFeature(
      ready,
      "objective:run-first-operating-period" as ObjectiveId
    );
    const groundedRunningSave: SaveGame = {
      ...reportsUnlocked,
      lastSimulatedAt: NOW,
      airline: { ...reportsUnlocked.airline, lastSimulatedAt: NOW },
      simulationConfig: { ...reportsUnlocked.simulationConfig, paused: false },
      aircraft: reportsUnlocked.aircraft.map((aircraft) => ({
        ...aircraft,
        maintenanceStatus: "grounded" as const
      }))
    };
    await repository.replace(groundedRunningSave);

    const store = createGameStore({ repository, now: () => NEXT_DAY, seed: 5 });
    await store.init();
    expect(await store.continueCareer(groundedRunningSave.id)).toBe(true);
    const catchUpReports = store.getState().catchUpReports;
    expect(catchUpReports).toHaveLength(1);
    expect(catchUpReports[0]?.stop?.reason).toBe("aircraft-grounded");

    const saveAfter = store.getState().save;
    if (!saveAfter) throw new Error("Expected save after catch-up.");
    const markup = renderToStaticMarkup(<ReportsPanel save={saveAfter} store={store} />);

    expect(markup).toContain("Catch-up report");
    expect(markup).toContain("Stopped early");
    expect(markup).toContain("Why catch-up stopped");
    expect(markup).toContain("An aircraft was grounded, so catch-up stopped");
    expect(markup).toContain("reason: aircraft-grounded");
    expect(markup).toContain("Stopped on May 4, 2026");
  });
});
