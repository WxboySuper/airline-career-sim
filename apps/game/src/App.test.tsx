import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  createInMemorySaveRepository,
  type AircraftTypeId,
  type AirlineLivery,
  type AirportId,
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
    expect(markup).toContain("Found the Airline");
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
