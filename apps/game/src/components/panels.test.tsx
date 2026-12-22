import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  createInMemorySaveRepository,
  type AircraftTypeId,
  type AirportId
} from "@airline-career-sim/shared";

import { createGameStore } from "../game/store";
import { describeScore } from "./AirportFacts";
import { ContextDrawer } from "./ContextDrawer";
import { FinancePanel, ReportsPanel } from "./WorkspacePanels";

const NOW = "2026-05-04T08:00:00.000Z";
const input = {
  airlineName: "Cedar Valley Air",
  founderName: "Jordan Vale",
  starterAirportId: "airport:kalo" as AirportId,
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

  it("renders aircraft condition, readiness, and missing-entity fallbacks", async () => {
    const { store, save } = await createStore();
    const aircraft = save.aircraft[0];
    if (!aircraft) throw new Error("Expected aircraft.");
    const markup = renderToStaticMarkup(
      <ContextDrawer
        save={save}
        selection={{ kind: "aircraft", aircraftId: aircraft.id }}
        store={store}
      />
    );
    expect(markup).toContain("Aster A-8 Courier");
    expect(markup).toContain("Airframe condition");
    expect(markup).toContain("Effective reliability");
    expect(markup).toContain("Registration");
    expect(markup).toContain("aircraft-portrait__art");
    expect(markup).toContain('viewBox="0 0 240 96"');
    expect(markup).toContain("Cedar Valley Air Aster A-8 Courier side profile");
    expect(markup).toContain("#3D6BFF");

    const missing = renderToStaticMarkup(
      <ContextDrawer
        save={save}
        selection={{ kind: "airport", airportId: "airport:missing" as AirportId }}
        store={store}
      />
    );
    expect(missing).toContain("not part of the current save");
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

    const financeMarkup = renderToStaticMarkup(<FinancePanel save={afterDay} store={store} />);
    expect(financeMarkup).toContain("Cash &amp; Operating Ledger");
    expect(financeMarkup).toContain("Current cash");
    expect(financeMarkup).toContain("Recurring obligations");
    expect(financeMarkup).toContain("Recorded income");

    const reportsMarkup = renderToStaticMarkup(<ReportsPanel save={afterDay} store={store} />);
    expect(reportsMarkup).toContain("Daily Operations Reports");
    expect(reportsMarkup).toContain("Mark report reviewed");
    expect(reportsMarkup).toContain("May 4, 2026");
    expect(reportsMarkup).toContain("Aircraft condition changes");

    const emptyFinance = renderToStaticMarkup(<FinancePanel save={save} store={store} />);
    expect(emptyFinance).toContain("No transactions recorded yet");
    const emptyReports = renderToStaticMarkup(<ReportsPanel save={save} store={store} />);
    expect(emptyReports).toContain("No operations reports stored yet");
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
