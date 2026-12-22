// @vitest-environment jsdom
import { act, createElement, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID,
  ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID
} from "@airline-career-sim/game-data";
import {
  acceptRegionalPartnerOffer,
  applyObjectiveUnlocks,
  declineRegionalPartnerOffer,
  makeRegionalPartnerTriggerAvailable,
  REGIONAL_PARTNER_RELIABILITY_TARGET
} from "@airline-career-sim/game-core";
import {
  createInMemorySaveRepository,
  saveGameSchema,
  type AircraftTypeId,
  type AirportId,
  type ObjectiveId,
  type SaveGame
} from "@airline-career-sim/shared";

import { createGameStore, type GameStore } from "../game/store";
import { GameScreen } from "./GameScreen";
import { PartnerOfferPanel } from "./PartnerOfferPanel";

vi.mock("../map/OpsMap", () => ({ OpsMap: () => null }));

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

const readySave = (save: SaveGame): SaveGame => {
  const attentionId = ACT_TWO_PARTNER_ATTENTION_OBJECTIVE_ID as ObjectiveId;
  const attention = save.objectives.find((objective) => objective.id === attentionId);
  if (!attention) throw new Error("Act 2 partner-attention objective missing.");
  const granted = applyObjectiveUnlocks(save, attention);
  if (!granted.ok) throw new Error(granted.error);
  return {
    ...granted.value,
    objectiveProgress: granted.value.objectiveProgress.map((progress) =>
      progress.objectiveId === attentionId ? { ...progress, status: "complete" as const } : progress
    ),
    airline: {
      ...granted.value.airline,
      reliability: REGIONAL_PARTNER_RELIABILITY_TARGET
    }
  };
};

const openSave = (save: SaveGame): SaveGame => {
  const opened = makeRegionalPartnerTriggerAvailable(readySave(save));
  if (!opened.ok) throw new Error(opened.error);
  return opened.value.save;
};

const acceptedSave = (save: SaveGame): SaveGame => {
  const accepted = acceptRegionalPartnerOffer(openSave(save));
  if (!accepted.ok) throw new Error(accepted.error.code);
  return accepted.value;
};

const declinedSave = (save: SaveGame): SaveGame => {
  const declined = declineRegionalPartnerOffer(openSave(save));
  if (!declined.ok) throw new Error(declined.error.code);
  return declined.value;
};

const withoutActThreeCatalog = (save: SaveGame): SaveGame => {
  const triggerId = ACT_THREE_PARTNER_TRIGGER_OBJECTIVE_ID as ObjectiveId;
  return {
    ...save,
    objectives: save.objectives.filter((objective) => objective.id !== triggerId),
    objectiveProgress: save.objectiveProgress.filter(
      (progress) => progress.objectiveId !== triggerId
    )
  };
};

const makeSpyStore = (store: GameStore) => {
  const openRegionalPartnerReview = vi.fn(async () => true);
  const decideRegionalPartnerOffer = vi.fn(async () => true);
  const spyStore: GameStore = {
    ...store,
    openRegionalPartnerReview,
    decideRegionalPartnerOffer
  };
  return { spyStore, openRegionalPartnerReview, decideRegionalPartnerOffer };
};

const mountPanel = async (save: SaveGame, store: GameStore) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(PartnerOfferPanel, { save, store })));
  return { host, root };
};

const buttonByText = (host: HTMLElement, label: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === label
  );
  if (!found) throw new Error(`No "${label}" button.`);
  return found;
};

const hasButton = (host: HTMLElement, label: string): boolean =>
  [...host.querySelectorAll("button")].some((button) => button.textContent?.trim() === label);

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

function LiveGameScreen({ store }: { store: GameStore }) {
  const state = useSyncExternalStore(store.subscribe, store.getState, store.getState);
  return <GameScreen state={state} store={store} nowIso={NOW} />;
}

const mountGameScreen = async (store: GameStore) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(LiveGameScreen, { store })));
  return { host, root };
};

const seedStoreWithSave = async (save: SaveGame) => {
  const repository = createInMemorySaveRepository();
  const seedStore = createGameStore({ repository, now: () => NOW, seed: 5 });
  await seedStore.init();
  await seedStore.createCareer(input);
  const baseSave = seedStore.getState().save;
  if (!baseSave) throw new Error("Expected seeded save.");
  const stored = await repository.replace({ ...save, id: baseSave.id });
  if (!stored.ok) throw new Error(stored.error);
  const store = createGameStore({ repository, now: () => NOW, seed: 5 });
  await store.init();
  const loaded = await store.continueCareer(baseSave.id);
  if (!loaded) throw new Error("Expected loaded save.");
  return { store, repository, saveId: baseSave.id };
};

describe("partner offer panel states", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows a locked offer with unmet readiness gates, unset terms, and no actions", async () => {
    const { store, save } = await createBaseStore();

    const markup = renderToStaticMarkup(<PartnerOfferPanel save={save} store={store} />);

    expect(markup).toContain('aria-label="Partner offer"');
    expect(markup).toContain("Prairie Crest partnership offer");
    expect(markup).toContain("Prairie Crest Regional");
    expect(markup).toContain(">Locked</span>");
    expect(markup).toContain("Complete Attract Partner Attention");
    expect(markup).toContain("Earn the Recurring Contracts unlock");
    expect(markup).toContain("Offer benefits");
    expect(markup).toContain("Partner funding");
    expect(markup).toContain("Offer restrictions");
    expect(markup).toContain("Less route freedom");
    expect(markup).toContain("Terms not set yet");
    expect(markup).toContain(">Not set</span>");
    expect(markup).not.toContain("Open offer review");
    expect(markup).not.toContain("Accept offer");
    expect(markup).not.toContain("Decline offer");
  });

  it("shows readiness met with an explicit open review action and does not open it automatically", async () => {
    const { store, save } = await createBaseStore();
    const ready = readySave(save);
    const markup = renderToStaticMarkup(<PartnerOfferPanel save={ready} store={store} />);

    expect(markup).toContain(">Ready to review</span>");
    expect(markup).toContain("Every readiness requirement is met.");
    expect(markup).toContain("Open offer review");
    expect(markup).not.toContain("Accept offer");
    expect(markup).not.toContain("Decline offer");

    const { spyStore, openRegionalPartnerReview, decideRegionalPartnerOffer } = makeSpyStore(store);
    const { host, root } = await mountPanel(ready, spyStore);
    expect(openRegionalPartnerReview).not.toHaveBeenCalled();
    expect(decideRegionalPartnerOffer).not.toHaveBeenCalled();

    await act(async () => buttonByText(host, "Open offer review").click());
    expect(openRegionalPartnerReview).toHaveBeenCalledTimes(1);
    expect(decideRegionalPartnerOffer).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it("requires an in-panel confirm step for decline and never calls window.confirm", async () => {
    const { store, save } = await createBaseStore();
    const open = openSave(save);
    const markup = renderToStaticMarkup(<PartnerOfferPanel save={open} store={store} />);

    expect(markup).toContain(">Offer open</span>");
    expect(markup).toContain("Accept offer");
    expect(markup).toContain("Decline offer");
    expect(markup).toContain("Each choice asks for confirmation");

    const confirmSpy = vi.spyOn(window, "confirm");
    const { spyStore, decideRegionalPartnerOffer } = makeSpyStore(store);
    const { host, root } = await mountPanel(open, spyStore);
    expect(decideRegionalPartnerOffer).not.toHaveBeenCalled();

    await act(async () => buttonByText(host, "Decline offer").click());
    expect(host.textContent).toContain("Confirm declining the offer");
    expect(host.textContent).toContain("The offer cannot be accepted later.");
    expect(decideRegionalPartnerOffer).not.toHaveBeenCalled();

    await act(async () => buttonByText(host, "Cancel").click());
    expect(host.textContent).not.toContain("Confirm declining the offer");
    expect(decideRegionalPartnerOffer).not.toHaveBeenCalled();

    await act(async () => buttonByText(host, "Decline offer").click());
    await act(async () => buttonByText(host, "Confirm decline").click());
    expect(decideRegionalPartnerOffer).toHaveBeenCalledTimes(1);
    expect(decideRegionalPartnerOffer).toHaveBeenCalledWith("decline");
    expect(confirmSpy).not.toHaveBeenCalled();
    act(() => root.unmount());
  });

  it("requires an in-panel confirm step for accept", async () => {
    const { store, save } = await createBaseStore();
    const open = openSave(save);
    const { spyStore, decideRegionalPartnerOffer } = makeSpyStore(store);
    const { host, root } = await mountPanel(open, spyStore);

    await act(async () => buttonByText(host, "Accept offer").click());
    expect(host.textContent).toContain("Confirm accepting the offer");
    expect(host.textContent).toContain("starts the first Prairie Crest partner contract");
    expect(decideRegionalPartnerOffer).not.toHaveBeenCalled();

    await act(async () => buttonByText(host, "Confirm accept").click());
    expect(decideRegionalPartnerOffer).toHaveBeenCalledTimes(1);
    expect(decideRegionalPartnerOffer).toHaveBeenCalledWith("accept");
    act(() => root.unmount());
  });

  it("shows the recorded accepted decision as final with no decision buttons", async () => {
    const { store, save } = await createBaseStore();
    const accepted = acceptedSave(save);

    const markup = renderToStaticMarkup(<PartnerOfferPanel save={accepted} store={store} />);

    expect(markup).toContain(">Accepted</span>");
    expect(markup).toContain("Accepted the Prairie Crest Regional partner offer");
    expect(markup).toContain("The decision is final.");
    expect(markup).toContain("the offer cannot be accepted or declined again");
    expect(markup).not.toContain("Open offer review");
    expect(markup).not.toContain("Accept offer");
    expect(markup).not.toContain("Decline offer");
  });

  it("shows the recorded declined decision as final with no contract and no decision buttons", async () => {
    const { store, save } = await createBaseStore();
    const declined = declinedSave(save);

    const markup = renderToStaticMarkup(<PartnerOfferPanel save={declined} store={store} />);

    expect(markup).toContain(">Declined</span>");
    expect(markup).toContain("Declined the Prairie Crest Regional partner offer");
    expect(markup).toContain("No partner contract was created");
    expect(markup).not.toContain("Open offer review");
    expect(markup).not.toContain("Accept offer");
    expect(markup).not.toContain("Decline offer");
  });

  it("explains an old save with no Act 3 catalog and keeps it loadable", async () => {
    const { store, save } = await createBaseStore();
    const legacy = withoutActThreeCatalog(save);

    const markup = renderToStaticMarkup(<PartnerOfferPanel save={legacy} store={store} />);

    expect(saveGameSchema.safeParse(legacy).success).toBe(true);
    expect(markup).toContain(">Unavailable</span>");
    expect(markup).toContain("predates the Act 3 catalog");
    expect(markup).toContain("Offer readiness");
    expect(markup).not.toContain("Open offer review");
    expect(markup).not.toContain("Accept offer");
    expect(markup).not.toContain("Decline offer");
  });
});

describe("partner offer shell relevance", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const renderShell = (save: SaveGame, store: GameStore, mode: string) =>
    renderToStaticMarkup(
      <GameScreen
        state={{ ...store.getState(), save, mode: mode as never }}
        store={store}
        nowIso={NOW}
      />
    );

  it("hides the command and panel when readiness is unmet or the save predates Act 3", async () => {
    const { store, save } = await createBaseStore();
    const lockedMarkup = renderShell(save, store, "partner");
    const legacyMarkup = renderShell(withoutActThreeCatalog(save), store, "partner");

    for (const markup of [lockedMarkup, legacyMarkup]) {
      expect(markup).not.toContain('aria-label="Partner offer"');
      expect(markup).not.toContain("workspace-panel partner-offer");
      expect(markup).not.toContain("Open offer review");
    }
  });

  it("shows the command when relevant but never opens the panel on its own", async () => {
    const { store, save } = await createBaseStore();
    const ready = readySave(save);
    const { spyStore, openRegionalPartnerReview, decideRegionalPartnerOffer } = makeSpyStore(store);

    const markup = renderShell(ready, spyStore, "map");

    expect(markup).toContain('aria-label="Partner offer"');
    expect(markup).not.toContain("workspace-panel partner-offer");
    expect(openRegionalPartnerReview).not.toHaveBeenCalled();
    expect(decideRegionalPartnerOffer).not.toHaveBeenCalled();
  });

  it("renders the panel for ready, open, accepted, and declined saves in partner mode", async () => {
    const { store, save } = await createBaseStore();
    const cases: Array<[SaveGame, string]> = [
      [readySave(save), "Open offer review"],
      [openSave(save), "Accept offer"],
      [acceptedSave(save), "Accepted the Prairie Crest Regional partner offer"],
      [declinedSave(save), "Declined the Prairie Crest Regional partner offer"]
    ];

    for (const [panelSave, expectedText] of cases) {
      const markup = renderShell(panelSave, store, "partner");
      expect(markup).toContain('aria-label="Partner offer"');
      expect(markup).toContain("workspace-panel partner-offer");
      expect(markup).toContain(expectedText);
    }
  });

  it("opens the review and records a final decline through the live shell", async () => {
    const { store: baseStore, save: baseSave } = await createBaseStore();
    const ready = readySave(baseSave);
    const { store, repository, saveId } = await seedStoreWithSave(ready);
    const { host, root } = await mountGameScreen(store);

    expect(store.getState().save?.objectiveProgress).toBeDefined();
    expect(store.getState().mode).toBe("map");

    await act(async () => buttonByText(host, "Partner").click());
    expect(store.getState().mode).toBe("partner");
    expect(host.querySelector('section[aria-label="Partner offer"]')).toBeTruthy();

    await act(async () => {
      buttonByText(host, "Open offer review").click();
      await flush();
    });
    const triggerId = "objective:review-partner-offer";
    expect(
      store
        .getState()
        .save?.objectiveProgress.find((progress) => progress.objectiveId === triggerId)?.status
    ).toBe("available");
    expect(store.getState().save?.storyState.majorDecisions).toEqual([]);

    await act(async () => buttonByText(host, "Decline offer").click());
    expect(store.getState().save?.storyState.majorDecisions).toEqual([]);
    await act(async () => {
      buttonByText(host, "Confirm decline").click();
      await flush();
    });

    const decided = store.getState().save;
    expect(decided?.storyState.majorDecisions.map((decision) => decision.id)).toEqual([
      "decision:decline-prairie-crest-offer"
    ]);
    expect(decided?.contracts).toEqual([]);
    expect(host.querySelector('section[aria-label="Partner offer"]')?.textContent).toContain(
      "Declined the Prairie Crest Regional partner offer"
    );
    expect(hasButton(host, "Accept offer")).toBe(false);
    const persisted = await repository.getById(saveId);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.storyState.majorDecisions.map((decision) => decision.id)).toEqual([
        "decision:decline-prairie-crest-offer"
      ]);
    }
    expect(baseStore.getState().save?.storyState.majorDecisions).toEqual([]);
    act(() => root.unmount());
  });

  it("accepts the offer through the live shell and persists the partner contract", async () => {
    const { save: baseSave } = await createBaseStore();
    const { store, repository, saveId } = await seedStoreWithSave(openSave(baseSave));
    const { host, root } = await mountGameScreen(store);

    await act(async () => buttonByText(host, "Partner").click());
    await act(async () => buttonByText(host, "Accept offer").click());
    expect(store.getState().save?.storyState.majorDecisions).toEqual([]);
    await act(async () => {
      buttonByText(host, "Confirm accept").click();
      await flush();
    });

    const decided = store.getState().save;
    expect(decided?.storyState.majorDecisions.map((decision) => decision.id)).toEqual([
      "decision:accept-prairie-crest-offer"
    ]);
    expect(
      decided?.contracts.find((contract) => contract.id === "contract:prairie-crest-first-partner")
        ?.status
    ).toBe("active");
    expect(host.querySelector('section[aria-label="Partner offer"]')?.textContent).toContain(
      "Accepted the Prairie Crest Regional partner offer"
    );
    const persisted = await repository.getById(saveId);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.contracts.map((contract) => contract.id)).toContain(
        "contract:prairie-crest-first-partner"
      );
    }
    act(() => root.unmount());
  });
});
