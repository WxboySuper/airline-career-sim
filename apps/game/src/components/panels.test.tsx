import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { applyObjectiveUnlocks } from "@airline-career-sim/game-core";
import {
  createInMemorySaveRepository,
  type AircraftTypeId,
  type AirportId,
  type ObjectiveId,
  type SaveGame
} from "@airline-career-sim/shared";

import { createGameStore } from "../game/store";
import { formatMoney } from "../game/format";
import { describeScore } from "./AirportFacts";
import { ContextDrawer } from "./ContextDrawer";
import { FinancePanel, FleetPanel, ReportsPanel } from "./WorkspacePanels";

const NOW = "2026-05-04T08:00:00.000Z";
const input = {
  airlineName: "Cedar Valley Air",
  founderName: "Jordan Vale",
  starterAirportId: "airport:kccy" as AirportId,
  starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const
};

const createStore = async () => {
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

const unlockFeature = (save: SaveGame, objectiveId: ObjectiveId): SaveGame => {
  const objective = save.objectives.find((candidate) => candidate.id === objectiveId);
  if (!objective) throw new Error(`Missing objective ${objectiveId}.`);
  const unlocked = applyObjectiveUnlocks(save, objective);
  if (!unlocked.ok) throw new Error(`Could not apply unlocks for ${objectiveId}.`);
  return unlocked.value;
};

describe("contextual drawer and workspace rendering", () => {
  it("renders real airport details and the first-route action before a route exists", async () => {
    const { store, save } = await createStore();
    const freshSave = { ...save };

    const markup = renderToStaticMarkup(
      <ContextDrawer
        save={freshSave}
        selection={{ kind: "airport", airportId: "airport:kmcw" as AirportId }}
        store={store}
      />
    );

    expect(markup).toContain("Mason City Municipal Airport");
    expect(markup).toContain("Open first route to MCW");
    expect(markup).toContain("Community Airport");
    expect(markup).toContain("Passenger demand");
    expect(markup).toContain('aria-label="Local"');
    expect(markup).not.toContain("Sample/stub");
    expect(markup).toContain("No airline route serves this airport yet.");
  });

  it("renders route details, schedule builder, and active schedule summaries", async () => {
    const { store } = await createStore();
    await store.openFirstRoute("airport:kmcw" as AirportId);
    expect(store.getState().save).not.toBeNull();
    await store.claimObjective();

    const routeSave = store.getState().save;
    if (!routeSave) throw new Error("Expected save after claim.");
    const beforeSchedule = renderToStaticMarkup(
      <ContextDrawer
        save={routeSave}
        selection={{ kind: "route", routeId: routeSave.routes[0]?.id as never }}
        store={store}
      />
    );
    expect(beforeSchedule).toContain("Build daily round trip");
    expect(beforeSchedule).toContain("Distance");
    expect(beforeSchedule).toContain("Local passenger interest");

    await store.buildFirstSchedule(routeSave.routes[0]?.id as never, "08:00", 35);
    const afterSchedule = store.getState().save;
    if (!afterSchedule) throw new Error("Expected save after schedule.");
    const markup = renderToStaticMarkup(
      <ContextDrawer
        save={afterSchedule}
        selection={{ kind: "route", routeId: afterSchedule.routes[0]?.id as never }}
        store={store}
      />
    );
    expect(markup).toContain("schedule:");
    expect(markup).toContain("active");
    expect(markup).toContain("08:00");
  });

  it("renders aircraft condition, readiness, and missing-entity fallbacks once maintenance view is unlocked", async () => {
    const { store, save } = await createStore();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Expected aircraft.");
    const selection = { kind: "aircraft" as const, aircraftId: aircraft.id };

    const locked = renderToStaticMarkup(
      <ContextDrawer save={save} selection={selection} store={store} />
    );
    expect(locked).toContain("Aircraft Condition and Maintenance View");
    expect(locked).toContain("Watch the Numbers");
    expect(locked).not.toContain("Airframe condition");
    expect(locked).not.toContain("Cabin condition");
    expect(locked).toContain("Range");
    expect(locked).toContain("Capacity");
    expect(locked).toContain("Monthly payment");

    const maintenanceSave = unlockFeature(save, "objective:watch-the-numbers" as ObjectiveId);
    const markup = renderToStaticMarkup(
      <ContextDrawer save={maintenanceSave} selection={selection} store={store} />
    );
    expect(markup).toContain("Aster A-8 Courier");
    expect(markup).toContain("Airframe condition");
    expect(markup).toContain("Effective reliability");
    expect(markup).toContain("Registration");
    expect(markup).toContain("aircraft-portrait__mark");
    expect(markup).not.toContain("side profile");
    expect(markup).toContain("#3D6BFF");

    const missing = renderToStaticMarkup(
      <ContextDrawer
        save={maintenanceSave}
        selection={{ kind: "airport", airportId: "airport:missing" as AirportId }}
        store={store}
      />
    );
    expect(missing).toContain("not part of the current save");
  });

  it("renders the fleet ledger with visible identity and assignment while gating condition and readiness", async () => {
    const { store, save } = await createStore();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Expected starter aircraft.");
    const aircraftType = save.aircraftTypes.find(
      (candidate) => candidate.id === aircraft.aircraftTypeId
    );
    if (!aircraftType) throw new Error("Expected starter aircraft type.");
    const base = save.airports.find((airport) => airport.id === aircraft.assignedBase);

    const locked = renderToStaticMarkup(<FleetPanel save={save} store={store} />);
    expect(locked).toContain("Fleet Ledger");
    expect(locked).toContain("1 aircraft");
    expect(locked).toContain("Fleet aircraft ledger");
    expect(locked).toContain(aircraft.registration);
    expect(locked).toContain(aircraftType.name);
    expect(locked).toContain(`${aircraftType.capacity} seats`);
    expect(locked).toContain(`${aircraftType.rangeNm} nm`);
    expect(locked).toContain(formatMoney(aircraft.monthlyPayment));
    expect(locked).toContain("starting-aircraft");
    expect(locked).toContain(base?.name ?? aircraft.assignedBase);
    expect(locked).toContain("Unassigned");
    expect(locked).toContain("Aircraft Condition and Maintenance View");
    expect(locked).toContain("Watch the Numbers");
    expect(locked).not.toContain(">Condition</th>");
    expect(locked).not.toContain(">Cabin condition</th>");
    expect(locked).not.toContain(">Reliability</th>");
    expect(locked).not.toContain(">Maintenance</th>");
    expect(locked).not.toContain(">Readiness</th>");
    expect(locked.match(/<button/g)).toHaveLength(1);
    expect(locked).toContain(">Inspect</button>");

    const unlocked = unlockFeature(save, "objective:watch-the-numbers" as ObjectiveId);
    const unlockedMarkup = renderToStaticMarkup(<FleetPanel save={unlocked} store={store} />);
    expect(unlockedMarkup).toContain(">Condition</th>");
    expect(unlockedMarkup).toContain(">Cabin condition</th>");
    expect(unlockedMarkup).toContain(">Reliability</th>");
    expect(unlockedMarkup).toContain(">Maintenance</th>");
    expect(unlockedMarkup).toContain(">Readiness</th>");
    expect(unlockedMarkup).toContain(`${aircraft.condition} / 100`);
    expect(unlockedMarkup).toContain(`${aircraft.cabinCondition} / 100`);
    expect(unlockedMarkup).toContain("Available");
    expect(unlockedMarkup).toContain("Ready");
    expect(unlockedMarkup).not.toContain("Aircraft Condition and Maintenance View");

    const groundedSave: SaveGame = {
      ...unlocked,
      aircraft: unlocked.aircraft.map((item) => ({
        ...item,
        maintenanceStatus: "grounded" as const
      }))
    };
    const groundedMarkup = renderToStaticMarkup(<FleetPanel save={groundedSave} store={store} />);
    expect(groundedMarkup).toContain("Grounded");
    expect(groundedMarkup).toContain("tag--danger");
    expect(groundedMarkup).toContain("Blocked");
  });

  it("shows an explicit empty fleet state without market or maintenance actions", async () => {
    const { store, save } = await createStore();
    const emptySave: SaveGame = { ...save, aircraft: [] };
    const markup = renderToStaticMarkup(<FleetPanel save={emptySave} store={store} />);

    expect(markup).toContain("Fleet Ledger");
    expect(markup).toContain("0 aircraft");
    expect(markup).toContain("No aircraft in the fleet yet");
    expect(markup).not.toContain("<table");
    expect(markup).not.toContain("<button");
  });

  it("shows locked workspace panels until their game-core unlocks are present", async () => {
    const { store, save } = await createStore();

    const lockedFinance = renderToStaticMarkup(<FinancePanel save={save} store={store} />);
    expect(lockedFinance).toContain("Locked");
    expect(lockedFinance).toContain("Business and Finance View");
    expect(lockedFinance).toContain("Take Work Where You Can Get It");
    expect(lockedFinance).not.toContain("Recorded income");

    const lockedReports = renderToStaticMarkup(<ReportsPanel save={save} store={store} />);
    expect(lockedReports).toContain("Locked");
    expect(lockedReports).toContain("Operations Report");
    expect(lockedReports).toContain("Run the First Operating Period");
    expect(lockedReports).not.toContain("Mark report reviewed");
  });

  it("shows empty workspace states after their unlocks are present but no data exists yet", async () => {
    const { store, save } = await createStore();
    const financeSave = unlockFeature(
      save,
      "objective:take-work-where-you-can-get-it" as ObjectiveId
    );
    const reportsSave = unlockFeature(save, "objective:run-first-operating-period" as ObjectiveId);

    const financeMarkup = renderToStaticMarkup(<FinancePanel save={financeSave} store={store} />);
    expect(financeMarkup).toContain("No transactions recorded yet");
    expect(financeMarkup).toContain("No categories recorded yet");
    expect(financeMarkup).toContain("Recurring obligations");

    const reportsMarkup = renderToStaticMarkup(<ReportsPanel save={reportsSave} store={store} />);
    expect(reportsMarkup).toContain("No operations reports stored yet");
    expect(reportsMarkup).toContain("No catch-up reports yet");
  });

  it("renders finance and report workspaces from a real simulated day", async () => {
    const { store, save } = await createStore();
    await store.openFirstRoute("airport:kmcw" as AirportId);
    await store.claimObjective();
    const afterClaim = store.getState().save;
    if (!afterClaim) throw new Error("Expected save after claim.");
    const routeId = afterClaim.routes[0]?.id;
    if (!routeId) throw new Error("Expected route.");
    await store.buildFirstSchedule(routeId, "08:00", 35);
    await store.claimObjective();
    await store.resume();
    await store.tick("2026-05-04T09:01:00.000Z");
    const afterDay = store.getState().save;
    if (!afterDay) throw new Error("Expected save after day.");
    expect(afterDay.reports).toHaveLength(1);

    const financeSave = unlockFeature(
      afterDay,
      "objective:take-work-where-you-can-get-it" as ObjectiveId
    );
    const financeMarkup = renderToStaticMarkup(<FinancePanel save={financeSave} store={store} />);
    expect(financeMarkup).toContain("Cash &amp; Operating Ledger");
    expect(financeMarkup).toContain("Current cash");
    expect(financeMarkup).toContain("Recurring obligations");
    expect(financeMarkup).toContain("Recorded income");

    const reportsSave = unlockFeature(
      afterDay,
      "objective:run-first-operating-period" as ObjectiveId
    );
    const reportsMarkup = renderToStaticMarkup(<ReportsPanel save={reportsSave} store={store} />);
    expect(reportsMarkup).toContain("Operations Reports");
    expect(reportsMarkup).toContain("Catch-up reports");
    expect(reportsMarkup).toContain("Catch-up report");
    expect(reportsMarkup).toContain("Days simulated");
    expect(reportsMarkup).toContain("Flight outcomes");
    expect(reportsMarkup).toContain("Cost breakdown");
    expect(reportsMarkup).toContain("Catch-up completed all converted operating days");
    expect(store.getState().catchUpReports).toHaveLength(1);
    expect(reportsMarkup).toContain("Daily Operations Reports");
    expect(reportsMarkup).toContain("Mark report reviewed");
    expect(reportsMarkup).toContain("May 4, 2026");
    expect(reportsMarkup).toContain("Aircraft condition changes");

    const emptyFinance = renderToStaticMarkup(<FinancePanel save={save} store={store} />);
    expect(emptyFinance).toContain("Business and Finance View");
    const emptyReports = renderToStaticMarkup(<ReportsPanel save={save} store={store} />);
    expect(emptyReports).toContain("Operations Report");
  });
});

describe("airport score words", () => {
  it("reads a score as the third of the scale it falls in", () => {
    expect([0, 33, 34, 66, 67, 100].map((score) => describeScore(score))).toEqual([
      "Low",
      "Low",
      "Medium",
      "Medium",
      "High",
      "High"
    ]);
  });
});
