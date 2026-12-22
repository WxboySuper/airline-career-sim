import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  createInMemorySaveRepository,
  type AircraftTypeId,
  type AirlineLivery,
  type AirportId,
  type SaveLoadResult,
  type SaveRepository
} from "@airline-career-sim/shared";

import { App } from "./App";
import { GameScreen } from "./components/GameScreen";
import { createGameStore } from "./game/store";

const NOW = "2026-05-04T08:00:00.000Z";

const readyStore = async (livery?: AirlineLivery) => {
  const store = createGameStore({
    repository: createInMemorySaveRepository(),
    now: () => NOW,
    seed: 5
  });
  await store.init();
  await store.createCareer({
    airlineName: "Cedar Valley Air",
    founderName: "Jordan Vale",
    starterAirportId: "airport:kccy" as AirportId,
    starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
    simulationPaceId: "standard",
    difficulty: "standard",
    livery
  });
  return store;
};

describe("game app", () => {
  it("exports the game app component", () => {
    expect(App).toBeTypeOf("function");
  });

  it("renders the new career and saved career start screen", () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup).toContain('class="start-screen"');
    expect(markup).toContain("Airline Career Simulator");
    expect(markup).toContain("New Career");
    expect(markup).toContain("Continue Career");
    expect(markup).toContain("Aster A-8 Courier");
    expect(markup).toContain("Standard: 60 minutes per day");
    expect(markup).toContain("Name your airline");
    expect(markup).toContain("Next");
    expect(markup).toContain("Auto-generate");
  });

  it("offers livery colors, tail emblems, and a a tail mark preview", () => {
    const markup = renderToStaticMarkup(<App />);

    expect(markup.match(/name="liveryColorId"/g)?.length ?? 0).toBeGreaterThanOrEqual(8);
    expect(markup.match(/name="tailEmblemId"/g)?.length ?? 0).toBeGreaterThanOrEqual(6);
    expect(markup).toContain("tail-badge__mark");
    expect(markup).not.toContain("side profile");
    expect(markup).toContain("Cobalt livery");
    expect(markup).toContain("North star tail mark");
    expect(markup).toContain("#3D6BFF");
  });

  it("renders the saved livery on the top-bar airline mark and shell variables", async () => {
    const store = await readyStore({ colorId: "violet", emblemId: "cedar" });
    const state = store.getState();

    const markup = renderToStaticMarkup(<GameScreen state={state} store={store} nowIso={NOW} />);

    expect(markup).toContain("top-bar__mark");
    expect(markup).toContain("#7A5AF8");
    expect(markup).toContain("Cedar Valley Air emblem: Cedar");
    expect(markup).toContain("--airline:#7A5AF8");
  });

  it("renders the full-screen operations shell from real save state", async () => {
    const store = await readyStore();
    const state = store.getState();

    const markup = renderToStaticMarkup(<GameScreen state={state} store={store} nowIso={NOW} />);

    expect(markup).toContain('class="game-shell"');
    expect(markup).toContain('class="ops-map"');
    expect(markup).toContain("Natural Earth (public domain)");
    expect(markup).toContain("Cedar Valley Air");
    expect(markup).toContain("Paused");
    expect(markup).toContain("Tracked objective");
    expect(markup).toContain("Choose the First Route");
    expect(markup).toContain("Resume");
    expect(markup).toContain("Standard · 60 real min / game day");
    expect(markup).toContain("No active scheduled flight");
  });

  it("renders a loading shell while a saved career loads and then shows the populated shell", async () => {
    const repository = createInMemorySaveRepository();
    const seedStore = createGameStore({ repository, now: () => NOW, seed: 5 });
    await seedStore.init();
    await seedStore.createCareer({
      airlineName: "Cedar Valley Air",
      founderName: "Jordan Vale",
      starterAirportId: "airport:kccy" as AirportId,
      starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
      simulationPaceId: "standard",
      difficulty: "standard"
    });
    const saveId = seedStore.getState().save?.id;
    if (!saveId) throw new Error("Expected created save.");
    const stored = await repository.getById(saveId);
    if (!stored.ok) throw new Error("Expected stored save.");

    let resolveLoad: (value: SaveLoadResult) => void = () => undefined;
    const pending = new Promise<SaveLoadResult>((resolve) => {
      resolveLoad = resolve;
    });
    const loadingStore = createGameStore({
      repository: {
        ...repository,
        getById: () => pending
      },
      now: () => NOW,
      seed: 5
    });
    await loadingStore.init();
    const continuing = loadingStore.continueCareer(saveId);

    expect(loadingStore.getState().screen).toBe("game");
    expect(loadingStore.getState().loading).toBe(true);
    expect(loadingStore.getState().save).toBeNull();

    const loadingMarkup = renderToStaticMarkup(<App store={loadingStore} />);
    expect(loadingMarkup).toContain('class="shell-state"');
    expect(loadingMarkup).toContain("Loading saved career");
    expect(loadingMarkup).toContain("Opening saved operations");
    expect(loadingMarkup).not.toContain('class="ops-map"');

    resolveLoad(stored);
    expect(await continuing).toBe(true);
    expect(loadingStore.getState().loading).toBe(false);
    expect(loadingStore.getState().save?.id).toBe(saveId);

    const readyMarkup = renderToStaticMarkup(<App store={loadingStore} />);
    expect(readyMarkup).toContain('class="game-shell"');
    expect(readyMarkup).toContain("Cedar Valley Air");
    expect(readyMarkup).not.toContain("Loading saved career");
  });

  it("renders locked workspace panel state in the shell before unlocks exist", async () => {
    const store = await readyStore();
    const state = { ...store.getState(), mode: "finance" as const };

    const markup = renderToStaticMarkup(<GameScreen state={state} store={store} nowIso={NOW} />);

    expect(markup).toContain("Cash &amp; Operating Ledger");
    expect(markup).toContain("Locked");
    expect(markup).toContain("Business and Finance View");
    expect(markup).toContain("Take Work Where You Can Get It");
    expect(markup).not.toContain("Recorded income");
  });

  it("renders the fleet ledger workspace from the shell mode", async () => {
    const store = await readyStore();
    const state = { ...store.getState(), mode: "fleet" as const };
    const markup = renderToStaticMarkup(<GameScreen state={state} store={store} nowIso={NOW} />);

    expect(markup).toContain('aria-label="Workspace commands"');
    expect(markup).toContain('aria-pressed="true"');
    expect(markup).toContain("Fleet Ledger");
    expect(markup).toContain("Aster A-8 Courier");
    expect(markup).toContain("Aircraft Condition and Maintenance View");
    expect(markup).not.toContain("Cash &amp; Operating Ledger");
  });

  it("renders the schedule board workspace from the shell mode", async () => {
    const store = await readyStore();
    const state = { ...store.getState(), mode: "schedule" as const };
    const markup = renderToStaticMarkup(<GameScreen state={state} store={store} nowIso={NOW} />);

    expect(markup).toContain("Schedule Board");
    expect(markup).toContain("No flights scheduled");
    expect(markup).toContain("Expand board");
    expect(markup).toContain("Schedule</button>");
    expect(markup).not.toContain("Fleet Ledger");
  });

  it("renders the inbox workspace from the shell mode with an unread command badge", async () => {
    const store = await readyStore();
    const state = { ...store.getState(), mode: "inbox" as const };
    const markup = renderToStaticMarkup(<GameScreen state={state} store={store} nowIso={NOW} />);

    expect(markup).toContain('aria-label="Inbox, 2 unread"');
    expect(markup).toContain("command-button__badge");
    expect(markup).toContain("Inbox workspace");
    expect(markup).toContain("Pick the route that lets us come home");
    expect(markup).toContain("We are open, but keep it simple");
    expect(markup).toContain("Maya Reyes");
    expect(markup).not.toContain("Fleet Ledger");
  });

  it("shows unsaved save failure state and retry action instead of hiding it", async () => {
    const base = createInMemorySaveRepository();
    const failing: SaveRepository = {
      ...base,
      async replace() {
        return { ok: false, error: "revision-conflict" };
      }
    };
    const failingStore = createGameStore({ repository: failing, now: () => NOW });
    await failingStore.init();
    await failingStore.createCareer({
      airlineName: "Air",
      founderName: "Jordan Vale",
      starterAirportId: "airport:kccy" as AirportId,
      starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
      simulationPaceId: "standard",
      difficulty: "standard"
    });
    expect(await failingStore.openFirstRoute("airport:kmcw" as AirportId)).toBe(false);

    const markup = renderToStaticMarkup(<App store={failingStore} />);

    expect(markup).toContain("Unsaved changes");
    expect(markup).toContain("Retry save");
    expect(markup).toContain("could not be saved");
  });
});
