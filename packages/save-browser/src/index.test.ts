import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";

import {
  CURRENT_FORMAT_VERSION,
  SaveEnvelopeError,
  type SaveGame
} from "@airline-career-sim/shared";
import { sampleSaveGame } from "../../game-data/src/index";
import { testSaveRepositoryContract } from "../../shared/test/saveRepositoryContract";
import { createIndexedDbSaveRepository } from "./index";

let databaseCounter = 0;

function createRepository() {
  databaseCounter += 1;
  return createIndexedDbSaveRepository({
    factory: new IDBFactory(),
    databaseName: `save-contract-${databaseCounter}`
  });
}

testSaveRepositoryContract("IndexedDB", createRepository);

describe("IndexedDB save repository recovery", () => {
  it("propagates unexpected IndexedDB write errors", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-unexpected-write-error";
    const database = await openDatabase(factory, databaseName);
    const add = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(() => {
      throw new Error("write failed");
    });
    const repository = createIndexedDbSaveRepository({ factory, databaseName });

    try {
      await expect(repository.create(sampleSaveGame)).rejects.toThrow("write failed");
    } finally {
      add.mockRestore();
      database.close();
    }
  });

  it.each(["error", "blocked"] as const)("reports a database open %s", async (eventType) => {
    const request = {
      error: new DOMException("open failed"),
      result: undefined,
      onupgradeneeded: null,
      onsuccess: null,
      onerror: null,
      onblocked: null
    } as unknown as IDBOpenDBRequest;
    const factory = {
      open: () => {
        queueMicrotask(() => {
          if (eventType === "error") {
            request.onerror?.call(request, new Event("error"));
          } else {
            request.onblocked?.call(request, new Event("blocked"));
          }
        });
        return request;
      }
    } as IDBFactory;
    const repository = createIndexedDbSaveRepository({ factory });

    await expect(repository.list()).rejects.toThrow(
      eventType === "error" ? "open failed" : "Opening the save database was blocked."
    );
  });

  it("reads legacy envelopes without revisions and uses browser defaults", async () => {
    const databaseName = "airline-career-sim-saves";
    const factory = new IDBFactory();
    Object.defineProperty(globalThis, "indexedDB", { configurable: true, value: factory });
    const database = await openDatabase(factory, databaseName);
    const transaction = database.transaction("saves", "readwrite");
    transaction.objectStore("saves").put({
      id: sampleSaveGame.id,
      envelope: JSON.stringify({
        formatVersion: CURRENT_FORMAT_VERSION,
        savedAt: sampleSaveGame.simulationConfig.createdAt,
        game: sampleSaveGame
      })
    });
    await transactionDone(transaction);

    const repository = createIndexedDbSaveRepository();
    expect((await repository.list())[0]?.revision).toBe(1);
    expect((await repository.replace(sampleSaveGame)).ok).toBe(true);
    expect((await repository.list())[0]?.revision).toBe(2);

    database.close();
  });

  it.each([
    ["corrupt-data", "{"],
    [
      "unsupported-future-version",
      JSON.stringify({
        formatVersion: CURRENT_FORMAT_VERSION + 1,
        savedAt: "2026-05-11T08:00:00.000Z",
        revision: 1,
        game: sampleSaveGame
      })
    ]
  ] as const)("surfaces %s and preserves the stored envelope", async (code, raw) => {
    const factory = new IDBFactory();
    const databaseName = `save-recovery-${code}`;
    const database = await openDatabase(factory, databaseName);
    const transaction = database.transaction("saves", "readwrite");
    transaction.objectStore("saves").put({ id: sampleSaveGame.id, envelope: raw });
    await transactionDone(transaction);

    const repository = createIndexedDbSaveRepository({ factory, databaseName });
    const replacement: SaveGame = structuredClone(sampleSaveGame);
    replacement.airline.name = "Must not overwrite";

    await expect(repository.getById(sampleSaveGame.id)).rejects.toMatchObject({ code });
    await expect(repository.replace(replacement, 1)).rejects.toMatchObject({ code });
    await expect(repository.list()).rejects.toMatchObject({ code });

    const verify = database.transaction("saves", "readonly");
    const record = await requestDone(verify.objectStore("saves").get(sampleSaveGame.id));
    expect(record).toEqual({ id: sampleSaveGame.id, envelope: raw });
    database.close();
  });

  it("rejects an invalid game before storing it", async () => {
    const repository = createRepository();
    const invalid = { ...sampleSaveGame, airline: { ...sampleSaveGame.airline, name: "" } };

    await expect(repository.create(invalid as SaveGame)).rejects.toBeInstanceOf(SaveEnvelopeError);
    expect(await repository.list()).toEqual([]);
  });
});

function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("saves", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

function requestDone<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
