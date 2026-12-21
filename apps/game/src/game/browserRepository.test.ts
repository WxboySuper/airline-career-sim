import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";

import type { AircraftTypeId, AirportId, SaveId } from "@airline-career-sim/shared";

import { createCareerSave } from "./actions";
import { createBrowserSaveRepository } from "./browserRepository";

const NOW = "2026-05-04T08:00:00.000Z";

const createSave = () => {
  const created = createCareerSave(
    {
      airlineName: "Cedar Valley Air",
      founderName: "Jordan Vale",
      starterAirportId: "airport:kalo" as AirportId,
      starterAircraftTypeId: "aircraft-type:aster-a8-courier" as AircraftTypeId,
      simulationPaceId: "standard",
      difficulty: "standard"
    },
    NOW
  );
  if (!created.ok) throw new Error(created.message);
  return created.save;
};

const originalIndexedDb = Object.getOwnPropertyDescriptor(globalThis, "indexedDB");

afterEach(() => {
  if (originalIndexedDb) {
    Object.defineProperty(globalThis, "indexedDB", originalIndexedDb);
  } else {
    Reflect.deleteProperty(globalThis, "indexedDB");
  }
});

describe("browser save repository facade", () => {
  it("rejects save operations when IndexedDB is unavailable", async () => {
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: undefined
    });
    const repository = createBrowserSaveRepository();

    await expect(repository.list()).rejects.toThrow(
      "Browser save storage is not available in this environment."
    );
  });

  it("opens IndexedDB lazily and persists a real career save", async () => {
    Object.defineProperty(globalThis, "indexedDB", {
      configurable: true,
      value: new IDBFactory()
    });
    const repository = createBrowserSaveRepository();
    const save = createSave();

    const created = await repository.create(save);
    expect(created.ok).toBe(true);

    const listed = await repository.list();
    expect(listed).toEqual([
      expect.objectContaining({ id: save.id, name: "Cedar Valley Air", revision: 1 })
    ]);

    const loaded = await repository.getById(save.id);
    expect(loaded).toEqual({ ok: true, value: save });

    const replaced = await repository.replace({ ...save, currentGameTime: NOW }, 1);
    expect(replaced.ok).toBe(true);
    expect((await repository.list())[0]?.revision).toBe(2);

    expect(await repository.delete(save.id)).toEqual({ ok: true });
    expect(await repository.getById("save:missing" as SaveId)).toEqual({
      ok: false,
      error: "not-found"
    });
    expect(await repository.delete("save:missing" as SaveId)).toEqual({
      ok: false,
      error: "not-found"
    });
  });
});
