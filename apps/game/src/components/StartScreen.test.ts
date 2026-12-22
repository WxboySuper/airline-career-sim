// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { GameStore, GameStoreState } from "../game/store";
import { StartScreen } from "./StartScreen";

const install = vi.fn();
vi.mock("../map/OpsMap", () => ({ OpsMap: () => null }));
vi.mock("../platform/updater", () => ({
  findUpdate: async () => ({ version: "0.1.0-dev.2", install })
}));

const save = { id: "save:one", name: "Cedar Valley Air", updatedAt: "2026-05-04T08:00:00.000Z" };
const state = { saves: [save] } as unknown as GameStoreState;

const render = async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(createElement(StartScreen, { store: {} as GameStore, state })));
  const button = (label: string) => {
    const found = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
    if (!found) throw new Error(`No "${label}" button.`);
    return found;
  };
  return { button, root, host };
};

/** Sets a controlled input the way a keystroke does, so React sees the change. */
const typeInto = (input: HTMLInputElement, value: string) => {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setValue?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

describe("title screen while an update installs", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("locks the menu so no game can start before the restart, and unlocks on failure", async () => {
    let fail: (reason: Error) => void = () => undefined;
    install.mockReturnValue(new Promise<void>((_, reject) => (fail = reject)));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { button, root } = await render();

    await act(async () => button("Update and restart").click());
    for (const label of ["Continue", "New Career", "Load game"]) {
      expect(button(label).disabled, label).toBe(true);
    }

    await act(async () => fail(new Error("offline")));
    for (const label of ["Continue", "New Career", "Load game", "Update and restart"]) {
      expect(button(label).disabled, label).toBe(false);
    }
    act(() => root.unmount());
  });
});

describe("starting airport picker", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("draws one page of starting airports and narrows them as the player types", async () => {
    const { button, root, host } = await render();
    await act(async () => button("New Career").click());

    const rows = () => host.querySelectorAll<HTMLInputElement>('input[name="starterAirportId"]');
    const count = () => host.querySelector("#starter-airport-count")?.textContent ?? "";
    expect(rows()).toHaveLength(40);
    expect(count()).toBe("Showing 40 of 881 starting airports.");

    const search = host.querySelector<HTMLInputElement>('input[name="airportSearch"]');
    if (!search) throw new Error("No airport search box.");
    await act(async () => typeInto(search, "charles city iowa"));

    expect(count()).toBe("Showing 1 of 1 starting airports.");
    expect(rows()).toHaveLength(1);
    expect(rows()[0]).toBeInstanceOf(HTMLInputElement);
    expect((rows()[0] as HTMLInputElement).value).toBe("airport:kccy");

    await act(async () => typeInto(search, "no such field"));
    expect(count()).toBe("No starting airports match.");
    act(() => root.unmount());
  });
});
