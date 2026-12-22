// @vitest-environment jsdom
import { act, createElement, useSyncExternalStore } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createInMemorySaveRepository,
  inboxMessageSchema,
  type AircraftTypeId,
  type AirportId,
  type InboxMessage,
  type SaveGame
} from "@airline-career-sim/shared";

import { createGameStore, type GameStore } from "../game/store";
import { GameScreen } from "./GameScreen";
import { InboxPanel } from "./InboxPanel";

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

const parseMessage = (inputMessage: Record<string, unknown>): InboxMessage =>
  inboxMessageSchema.parse(inputMessage);

const withMessages = (save: SaveGame, messages: InboxMessage[]): SaveGame => ({
  ...save,
  inboxMessages: messages,
  inboxState: {
    ...save.inboxState,
    messageIds: messages.map((message) => message.id),
    unreadMessageIds: messages.filter((message) => !message.read).map((message) => message.id)
  }
});

const mountPanel = async (save: SaveGame, store: GameStore) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(InboxPanel, { save, store })));
  return { host, root };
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

const findListButton = (host: HTMLElement, subject: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button.inbox-list__item")].find((button) =>
    button.textContent?.includes(subject)
  );
  if (!found) throw new Error(`No inbox message button for "${subject}".`);
  return found as HTMLButtonElement;
};

const findActionButton = (host: HTMLElement, label: string): HTMLButtonElement => {
  const found = [...host.querySelectorAll(".inbox-reading-pane__action button")].find(
    (button) => button.textContent === label
  );
  if (!found) throw new Error(`No inbox action button "${label}".`);
  return found as HTMLButtonElement;
};

describe("inbox workspace states", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("shows Maya guidance in a message list and switches the reading pane", async () => {
    const { store, save } = await createReadyStore();
    const { host, root } = await mountPanel(save, store);

    expect(host.querySelector('section[aria-label="Inbox"]')).toBeTruthy();
    expect(host.textContent).toContain("2 messages · 2 unread");
    expect(host.querySelectorAll("button.inbox-list__item")).toHaveLength(2);
    expect(host.querySelectorAll(".inbox-list__unread-dot")).toHaveLength(2);

    const pane = host.querySelector(".inbox-reading-pane");
    expect(pane?.textContent).toContain("Maya Reyes");
    expect(pane?.textContent).toContain("Co-Founder");
    expect(pane?.textContent).toContain("Story");
    expect(pane?.textContent).toContain("Unread");
    expect(pane?.textContent).toContain("Pick the route that lets us come home");
    expect(pane?.textContent).toContain("For the first route, distance is risk.");
    expect(pane?.textContent).toContain("Choose something close, repeatable");
    expect(pane?.textContent).toContain("Related objective");
    expect(pane?.textContent).toContain("Choose the First Route · active");
    expect(pane?.textContent).toContain("Reward unlock");
    expect(pane?.textContent).toContain("Simplified Route Planning");
    expect(pane?.textContent).toContain("Open Route Planning");
    expect(host.querySelectorAll(".inbox-message-body p")).toHaveLength(2);

    await act(async () => findListButton(host, "We are open, but keep it simple").click());

    const nextPane = host.querySelector(".inbox-reading-pane");
    expect(nextPane?.textContent).toContain("We are open, but keep it simple");
    expect(nextPane?.textContent).toContain("The airline exists now. That is the good news.");
    expect(nextPane?.textContent).not.toContain("For the first route, distance is risk.");
    expect(
      findListButton(host, "We are open, but keep it simple").getAttribute("aria-current")
    ).toBe("true");
    expect(
      findListButton(host, "Pick the route that lets us come home").getAttribute("aria-current")
    ).toBeNull();

    act(() => root.unmount());
  });

  it("marks opened messages read and lowers the unread command badge", async () => {
    const { store } = await createReadyStore();
    await store.setMode("inbox");
    const { host, root } = await mountGameScreen(store);

    const inboxButton = () => {
      const found = host.querySelector('nav.command-rail button[aria-label^="Inbox"]');
      if (!found) throw new Error("Expected Inbox command button.");
      return found;
    };

    expect(inboxButton().getAttribute("aria-label")).toBe("Inbox, 1 unread");
    expect(store.getState().save?.inboxMessages.filter((message) => message.read)).toHaveLength(1);
    expect(host.querySelector(".inbox-reading-pane")?.textContent).toContain("Read");

    await act(async () => findListButton(host, "We are open, but keep it simple").click());

    expect(inboxButton().getAttribute("aria-label")).toBe("Inbox");
    expect(host.querySelector(".command-button__badge")).toBeNull();
    expect(store.getState().save?.inboxMessages.every((message) => message.read)).toBe(true);
    expect(store.getState().save?.inboxState.unreadMessageIds).toEqual([]);

    act(() => root.unmount());
  });

  it("shows an explicit empty state when the inbox has no messages", async () => {
    const { store, save } = await createReadyStore();
    const emptySave = withMessages(save, []);

    const markup = renderToStaticMarkup(<InboxPanel save={emptySave} store={store} />);

    expect(markup).toContain("Inbox");
    expect(markup).toContain("0 messages · 0 unread");
    expect(markup).toContain("No messages in the inbox yet");
    expect(markup).not.toContain("inbox-list");
    expect(markup).not.toContain("inbox-reading-pane");
  });

  it("shows a locked notice instead of saved messages when the inbox unlock is missing", async () => {
    const { store, save } = await createReadyStore();
    const lockedSave: SaveGame = {
      ...save,
      airline: {
        ...save.airline,
        featureUnlocks: save.airline.featureUnlocks.filter((id) => id !== "unlock:inbox")
      }
    };

    const markup = renderToStaticMarkup(<InboxPanel save={lockedSave} store={store} />);

    expect(markup).toContain('aria-label="Inbox locked"');
    expect(markup).toContain("Locked");
    expect(markup).toContain("Receives co-founder guidance, operational notices, and early");
    expect(markup).toContain("Continue the career path to unlock this feature.");
    expect(markup).not.toContain("Pick the route that lets us come home");
    expect(markup).not.toContain("inbox-list");
    expect(markup).not.toContain("Open Route Planning");
  });

  it("routes message actions only to existing workspaces and explicit unavailable states", async () => {
    const { store, save } = await createReadyStore();
    const messages = [
      parseMessage({
        id: "message:test-schedule",
        sender: "Dispatch",
        senderRole: "dispatch",
        subject: "Schedule note",
        body: "Schedule body.",
        category: "operations",
        createdAt: "2026-05-04T09:06:00.000Z",
        read: false,
        archived: false,
        actionTarget: { type: "open-schedule-board" }
      }),
      parseMessage({
        id: "message:test-report",
        sender: "Dispatch",
        senderRole: "dispatch",
        subject: "Report note",
        body: "Report body.",
        category: "operations",
        createdAt: "2026-05-04T09:05:00.000Z",
        read: false,
        archived: false,
        actionTarget: { type: "view-report" }
      }),
      parseMessage({
        id: "message:test-finance",
        sender: "Maya Reyes",
        senderRole: "co-founder",
        subject: "Finance note",
        body: "Finance body.",
        category: "finance",
        createdAt: "2026-05-04T09:04:00.000Z",
        read: false,
        archived: false,
        actionTarget: { type: "view-finance" }
      }),
      parseMessage({
        id: "message:test-maintenance",
        sender: "Maya Reyes",
        senderRole: "co-founder",
        subject: "Maintenance note",
        body: "Maintenance body.",
        category: "operations",
        createdAt: "2026-05-04T09:03:00.000Z",
        read: false,
        archived: false,
        actionTarget: { type: "view-maintenance" }
      }),
      parseMessage({
        id: "message:test-objective",
        sender: "Maya Reyes",
        senderRole: "co-founder",
        subject: "Objective note",
        body: "Objective body.",
        category: "story",
        createdAt: "2026-05-04T09:02:00.000Z",
        read: false,
        archived: false,
        actionTarget: {
          type: "view-objective",
          targetId: "objective:choose-first-route"
        }
      }),
      parseMessage({
        id: "message:test-contract",
        sender: "Contract Board",
        senderRole: "system",
        subject: "Contract note",
        body: "Contract body.",
        category: "contract",
        createdAt: "2026-05-04T09:01:00.000Z",
        read: false,
        archived: false,
        actionTarget: { type: "view-contract" }
      }),
      parseMessage({
        id: "message:test-certification",
        sender: "Certification Office",
        senderRole: "system",
        subject: "Certification note",
        body: "Certification body.",
        category: "system",
        createdAt: "2026-05-04T09:00:00.000Z",
        read: false,
        archived: false,
        actionTarget: { type: "view-certification" }
      }),
      parseMessage({
        id: "message:test-inbox-link",
        sender: "System",
        senderRole: "system",
        subject: "Inbox link note",
        body: "Inbox link body.",
        category: "system",
        createdAt: "2026-05-04T08:59:00.000Z",
        read: false,
        archived: false,
        actionTarget: { type: "view-inbox", targetId: "message:test-schedule" }
      })
    ];
    const customSave = withMessages(save, messages);
    const setMode = vi.fn(async () => undefined);
    const spyStore: GameStore = { ...store, setMode };
    const { host, root } = await mountPanel(customSave, spyStore);

    expect(setMode).not.toHaveBeenCalled();

    const selectMessage = async (subject: string): Promise<void> => {
      await act(async () => findListButton(host, subject).click());
    };
    const clickAction = async (label: string): Promise<void> => {
      const button = findActionButton(host, label);
      await act(async () => button.click());
    };

    const navigationCases: Array<[string, string, string]> = [
      ["Schedule note", "Open Schedule Board", "schedule"],
      ["Report note", "Open Operations Report", "reports"],
      ["Finance note", "Open Finance Ledger", "finance"],
      ["Maintenance note", "Open Fleet Ledger", "fleet"],
      ["Objective note", "View Tracked Objective", "map"]
    ];
    for (const [subject, label, mode] of navigationCases) {
      await selectMessage(subject);
      setMode.mockClear();
      await clickAction(label);
      expect(setMode).toHaveBeenCalledTimes(1);
      expect(setMode).toHaveBeenCalledWith(mode);
    }

    await selectMessage("Contract note");
    const contractButton = findActionButton(host, "View Contract");
    expect(contractButton.disabled).toBe(true);
    expect(host.querySelector(".inbox-reading-pane__action")?.textContent).toContain(
      "The Contracts workspace is not available in this shell yet."
    );
    setMode.mockClear();
    await act(async () => contractButton.click());
    expect(setMode).not.toHaveBeenCalled();

    await selectMessage("Certification note");
    const certificationButton = findActionButton(host, "View Certification");
    expect(certificationButton.disabled).toBe(true);
    expect(host.querySelector(".inbox-reading-pane__action")?.textContent).toContain(
      "Commuter certification decisions are not available in this shell yet."
    );

    await selectMessage("Inbox link note");
    setMode.mockClear();
    await clickAction("Open Message");
    expect(setMode).not.toHaveBeenCalled();
    expect(host.querySelector(".inbox-reading-pane")?.textContent).toContain("Schedule note");

    act(() => root.unmount());
  });

  it("shows read, archived, and related route and aircraft references from the save", async () => {
    const { store } = await createReadyStore();
    await store.openFirstRoute("airport:kmcw" as AirportId);
    const routeSave = store.getState().save;
    if (!routeSave) throw new Error("Expected save after opening route.");
    const route = routeSave.routes[0];
    const aircraft = routeSave.aircraft[0];
    if (!route || !aircraft) throw new Error("Expected route and aircraft.");
    const origin = routeSave.airports.find((airport) => airport.id === route.originAirportId);
    const destination = routeSave.airports.find(
      (airport) => airport.id === route.destinationAirportId
    );
    const originCode = origin?.iata || origin?.icao || route.originAirportId;
    const destinationCode = destination?.iata || destination?.icao || route.destinationAirportId;

    const customSave = withMessages(routeSave, [
      parseMessage({
        id: "message:test-archived",
        sender: "System",
        senderRole: "system",
        subject: "Archived notice",
        body: "Old body.",
        category: "system",
        createdAt: "2026-05-04T10:00:00.000Z",
        read: true,
        archived: true,
        relatedRouteId: route.id,
        relatedAircraftId: aircraft.id
      }),
      parseMessage({
        id: "message:test-active",
        sender: "Maya Reyes",
        senderRole: "co-founder",
        subject: "Active notice",
        body: "Active body.",
        category: "story",
        createdAt: "2026-05-04T09:59:00.000Z",
        read: false,
        archived: false
      })
    ]);

    const markup = renderToStaticMarkup(<InboxPanel save={customSave} store={store} />);

    expect(markup).toContain("2 messages · 1 unread");
    expect(markup).toContain("Archived notice");
    expect(markup).toContain(">Read</span>");
    expect(markup).toContain("Archived");
    expect(markup).toContain("Related route");
    expect(markup).toContain(`${originCode} → ${destinationCode}`);
    expect(markup).toContain("Related aircraft");
    expect(markup).toContain(aircraft.registration);
  });
});
