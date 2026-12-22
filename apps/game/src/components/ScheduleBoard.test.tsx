// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createInMemorySaveRepository,
  type AircraftInstanceId,
  type AircraftTypeId,
  type AirportId,
  type FlightId,
  type SaveGame
} from "@airline-career-sim/shared";

import { createGameStore } from "../game/store";
import { ScheduleBoardPanel } from "./ScheduleBoard";

const NOW = "2026-05-04T08:00:00.000Z";
const input = {
  airlineName: "Cedar Valley Air",
  founderName: "Jordan Vale",
  starterAirportId: "airport:kccy" as AirportId,
  starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const
};

const createBaseStore = async () => {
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

const createScheduledStore = async () => {
  const { store } = await createBaseStore();
  await store.openFirstRoute("airport:kmcw" as AirportId);
  await store.claimObjective();
  const routeSave = store.getState().save;
  if (!routeSave) throw new Error("Expected save after route claim.");
  const routeId = routeSave.routes[0]?.id;
  if (!routeId) throw new Error("Expected opened route.");
  await store.buildFirstSchedule(routeId, "08:00", 35);
  const save = store.getState().save;
  if (!save) throw new Error("Expected save after schedule.");
  return { store, save, routeId };
};

const findButton = (host: HTMLElement, label: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find((button) => button.textContent === label);
  if (!found) throw new Error(`No "${label}" button.`);
  return found as HTMLButtonElement;
};

const setInputValue = (inputElement: HTMLInputElement, value: string): void => {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(inputElement, value);
  inputElement.dispatchEvent(new Event("input", { bubbles: true }));
  inputElement.dispatchEvent(new Event("change", { bubbles: true }));
};

const mountBoard = async (save: SaveGame, store: ReturnType<typeof createGameStore>) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(ScheduleBoardPanel, { save, store })));
  return { host, root };
};

describe("schedule board workspace states", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows an explicit empty state when the fleet has no aircraft", async () => {
    const { store, save } = await createBaseStore();
    const emptySave: SaveGame = { ...save, aircraft: [], schedules: [] };

    const markup = renderToStaticMarkup(<ScheduleBoardPanel save={emptySave} store={store} />);

    expect(markup).toContain("Schedule Board");
    expect(markup).toContain("0 aircraft · 0 flights");
    expect(markup).toContain("No aircraft in the fleet yet");
    expect(markup).not.toContain("schedule-board__grid");
    expect(markup).not.toContain("Expand board");
    expect(markup).not.toContain("Route schedules");
  });

  it("renders one row per fleet aircraft with an unscheduled state before schedules exist", async () => {
    const { store, save } = await createBaseStore();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Expected starter aircraft.");

    const markup = renderToStaticMarkup(<ScheduleBoardPanel save={save} store={store} />);

    expect(markup).toContain("Schedule Board");
    expect(markup).toContain("1 aircraft · 0 flights");
    expect(markup).toContain("00:00");
    expect(markup).toContain("21:00");
    expect(markup).toContain(aircraft.registration);
    expect(markup).toContain("Aster A-8 Courier");
    expect(markup).toContain("No flights scheduled");
    expect(markup).toContain("Utilization 0%");
    expect(markup).toContain("No routes are open yet");
    expect(markup).toContain("Expand board");
    expect(markup).not.toContain("Conflicts and blocked flights");
  });

  it("renders populated flight and turn blocks with route, utilization, and scheduled route state", async () => {
    const { store, save } = await createScheduledStore();
    const aircraft = save.aircraft[0];
    const schedule = save.schedules[0];
    const outbound = schedule?.flights[0];
    if (!aircraft || !schedule || !outbound) {
      throw new Error("Expected scheduled flight.");
    }
    const origin = save.airports.find((airport) => airport.id === outbound.originAirportId);
    const destination = save.airports.find(
      (airport) => airport.id === outbound.destinationAirportId
    );
    const originCode = origin ? origin.iata || origin.icao : outbound.originAirportId;
    const destinationCode = destination
      ? destination.iata || destination.icao
      : outbound.destinationAirportId;
    const occupiedMinutes = schedule.flights.reduce(
      (total, flight) => total + flight.blockTimeMinutes + flight.turnTimeMinutes,
      0
    );
    const utilization = Math.min(100, Math.round((occupiedMinutes / 1440) * 100));

    const markup = renderToStaticMarkup(<ScheduleBoardPanel save={save} store={store} />);

    expect(markup).toContain('aria-label="Schedule board"');
    expect(markup).toContain("1 aircraft · 2 flights");
    expect(markup).toContain(aircraft.registration);
    expect(markup).toContain(`${originCode} → ${destinationCode}`);
    expect(markup).toContain(`${outbound.departureTimeLocal}–${outbound.arrivalTimeLocal}`);
    expect(markup).toContain(`Turn time ${outbound.turnTimeMinutes} min`);
    expect(markup).toContain(`Utilization ${utilization}%`);
    expect(markup).toContain("active");
    expect(markup).toContain("Scheduled");
    expect(markup).toContain("Expand board");
    expect(markup).not.toContain("No flights scheduled");
    expect(markup).not.toContain("Conflicts and blocked flights");
    expect(markup).not.toContain("Build daily round trip");
  });

  it("shows game-core overlap conflicts and marks conflicting flight blocks", async () => {
    const { store, save } = await createScheduledStore();
    const schedule = save.schedules[0];
    const outbound = schedule?.flights[0];
    if (!schedule || !outbound) throw new Error("Expected scheduled flight.");
    const conflictingFlight = {
      ...outbound,
      id: "flight:conflict-check" as FlightId,
      departureTimeLocal: "08:01"
    };
    const conflictingSave: SaveGame = {
      ...save,
      schedules: [{ ...schedule, flights: [...schedule.flights, conflictingFlight] }]
    };

    const markup = renderToStaticMarkup(
      <ScheduleBoardPanel save={conflictingSave} store={store} />
    );

    expect(markup).toContain("Conflicts and blocked flights");
    expect(markup).toContain("Conflict");
    expect(markup).toContain("Aircraft schedule overlaps an existing flight block.");
    expect(markup).toContain("schedule-overlap-detected");
    expect(markup).toContain("schedule-block--conflict");
    expect(markup).toContain("3 findings");
    expect(markup).not.toContain("Blocked");
  });

  it("shows game-core blocked reasons when an aircraft is grounded", async () => {
    const { store, save } = await createScheduledStore();
    const groundedSave: SaveGame = {
      ...save,
      aircraft: save.aircraft.map((aircraft) => ({
        ...aircraft,
        maintenanceStatus: "grounded" as const
      }))
    };

    const markup = renderToStaticMarkup(<ScheduleBoardPanel save={groundedSave} store={store} />);

    expect(markup).toContain("Conflicts and blocked flights");
    expect(markup).toContain("Blocked");
    expect(markup).toContain("Grounded");
    expect(markup).toContain("Schedule aircraft is grounded or in maintenance.");
    expect(markup).toContain("schedule-aircraft-unavailable");
    expect(markup).toContain("schedule-block--blocked");
  });

  it("locks the board when the schedule board feature unlock is missing", async () => {
    const { store, save } = await createBaseStore();
    const lockedSave: SaveGame = {
      ...save,
      airline: {
        ...save.airline,
        featureUnlocks: save.airline.featureUnlocks.filter(
          (unlockId) => unlockId !== "unlock:simplified-schedule-board"
        )
      }
    };

    const markup = renderToStaticMarkup(<ScheduleBoardPanel save={lockedSave} store={store} />);

    expect(markup).toContain("Locked");
    expect(markup).toContain("Simplified Schedule Board");
    expect(markup).not.toContain("No flights scheduled");
  });

  it("renders one row per aircraft across the whole fleet", async () => {
    const { store, save } = await createScheduledStore();
    const first = save.aircraft[0];
    if (!first) throw new Error("Expected starter aircraft.");
    const second = {
      ...first,
      id: "aircraft:second-frame" as AircraftInstanceId,
      registration: "CVA-A-8-2",
      assignedScheduleId: undefined
    };
    const fleetSave: SaveGame = { ...save, aircraft: [first, second] };

    const markup = renderToStaticMarkup(<ScheduleBoardPanel save={fleetSave} store={store} />);

    expect(markup).toContain("2 aircraft · 2 flights");
    expect(markup).toContain(first.registration);
    expect(markup).toContain(second.registration);
    expect(markup.match(/class="schedule-board__row"/g)).toHaveLength(2);
    expect(markup).toContain("No flights scheduled");
  });

  it("expands and collapses the board into a large view", async () => {
    const { store, save } = await createScheduledStore();
    const { host, root } = await mountBoard(save, store);

    expect(host.querySelector(".schedule-board")?.className).not.toContain(
      "schedule-board--expanded"
    );
    const expand = findButton(host, "Expand board");
    expect(expand.getAttribute("aria-pressed")).toBe("false");

    await act(async () => expand.click());
    expect(host.querySelector(".schedule-board")?.className).toContain("schedule-board--expanded");
    const collapse = findButton(host, "Collapse board");
    expect(collapse.getAttribute("aria-pressed")).toBe("true");

    await act(async () => collapse.click());
    expect(host.querySelector(".schedule-board")?.className).not.toContain(
      "schedule-board--expanded"
    );
    act(() => root.unmount());
  });

  it("builds the first round trip from the board through shared game-core validation", async () => {
    const { store } = await createBaseStore();
    await store.openFirstRoute("airport:kmcw" as AirportId);
    await store.claimObjective();
    const save = store.getState().save;
    if (!save) throw new Error("Expected save with route.");
    const { host, root } = await mountBoard(save, store);
    const form = host.querySelector("form");
    const turnInput = host.querySelector('input[type="number"]');
    if (!form || !(turnInput instanceof HTMLInputElement)) {
      throw new Error("Expected schedule form.");
    }

    await act(async () => setInputValue(turnInput, "5"));
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "Turn time does not meet the minimum required for this aircraft."
    );
    expect(store.getState().save?.schedules).toHaveLength(0);

    await act(async () => setInputValue(turnInput, "35"));
    await act(async () => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    const schedules = store.getState().save?.schedules ?? [];
    expect(schedules).toHaveLength(1);
    expect(schedules[0]?.status).toBe("active");
    expect(schedules[0]?.flights).toHaveLength(2);
    expect(host.querySelector('[role="alert"]')).toBeNull();
    act(() => root.unmount());
  });
});
