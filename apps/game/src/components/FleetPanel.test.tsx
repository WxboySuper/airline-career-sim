// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createInMemorySaveRepository,
  type AircraftTypeId,
  type AirportId
} from "@airline-career-sim/shared";

import { createGameStore, type GameStore } from "../game/store";
import { FleetPanel } from "./WorkspacePanels";

const NOW = "2026-05-04T08:00:00.000Z";
const input = {
  airlineName: "Cedar Valley Air",
  founderName: "Jordan Vale",
  starterAirportId: "airport:kccy" as AirportId,
  starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const
};

const createReadyStore = async () => {
  const store = createGameStore({
    repository: createInMemorySaveRepository(),
    now: () => NOW,
    seed: 5
  });
  await store.init();
  await store.createCareer(input);
  const save = store.getState().save;
  if (!save) throw new Error("Expected created save.");
  return { store, save };
};

describe("fleet ledger workspace actions", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens the aircraft details drawer on the map when Inspect is clicked", async () => {
    const { store, save } = await createReadyStore();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Expected starter aircraft.");
    const setMode = vi.fn(async () => undefined);
    const select = vi.fn(async () => undefined);
    const spyStore: GameStore = { ...store, setMode, select };

    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.createElement("div");
    const root = createRoot(host);
    await act(async () => root.render(createElement(FleetPanel, { save, store: spyStore })));
    const inspect = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "Inspect"
    );
    if (!inspect) throw new Error("Expected Inspect button.");

    await act(async () => inspect.click());

    expect(setMode).toHaveBeenCalledWith("map");
    expect(select).toHaveBeenCalledWith({ kind: "aircraft", aircraftId: aircraft.id });
    act(() => root.unmount());
  });
});
