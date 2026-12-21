import { performance } from "node:perf_hooks";
import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { describe, expect, it, vi } from "vitest";

vi.mock("@airline-career-sim/shared", { spy: true });

import * as shared from "@airline-career-sim/shared";
import {
  CURRENT_FORMAT_VERSION,
  SaveEnvelopeError,
  type SaveGame,
  type SaveId,
  type SaveMetadata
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

function makeSaveWithTransactions(id: SaveId, transactionCount: number): SaveGame {
  const save = structuredClone(sampleSaveGame);
  save.id = id;
  save.financeState.transactionHistory = Array.from({ length: transactionCount }, (_, index) => ({
    id: `tx-${index}`,
    occurredAt: "2026-05-11T08:00:00.000Z",
    amount: 1250,
    category: "passenger-revenue",
    memo: `Flight revenue #${index}`
  }));
  return save;
}

testSaveRepositoryContract("IndexedDB", createRepository);

describe("IndexedDB save repository recovery", () => {
  it("propagates unexpected IndexedDB write errors", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-unexpected-write-error";
    const database = await openDatabase(factory, databaseName);
    database.close();
    const add = vi.spyOn(IDBObjectStore.prototype, "add").mockImplementation(() => {
      throw new Error("write failed");
    });
    const repository = createIndexedDbSaveRepository({ factory, databaseName });

    try {
      await expect(repository.create(sampleSaveGame)).rejects.toThrow("write failed");
    } finally {
      add.mockRestore();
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
    database.close();

    const repository = createIndexedDbSaveRepository();
    expect((await repository.list())[0]?.revision).toBe(1);
    expect((await repository.replace(sampleSaveGame)).ok).toBe(true);
    expect((await repository.list())[0]?.revision).toBe(2);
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
    database.close();

    const repository = createIndexedDbSaveRepository({ factory, databaseName });
    const replacement: SaveGame = structuredClone(sampleSaveGame);
    replacement.airline.name = "Must not overwrite";

    await expect(repository.getById(sampleSaveGame.id)).rejects.toMatchObject({ code });
    await expect(repository.replace(replacement, 1)).rejects.toMatchObject({ code });
    await expect(repository.list()).rejects.toMatchObject({ code });
    await expect(repository.delete(sampleSaveGame.id)).rejects.toMatchObject({ code });

    const reopened = await openCurrentDatabase(factory, databaseName);
    const verify = reopened.transaction("saves", "readonly");
    const record = await requestDone(verify.objectStore("saves").get(sampleSaveGame.id));
    expect(record).toEqual({ id: sampleSaveGame.id, envelope: raw });
    reopened.close();
  });

  it("rejects an invalid game before storing it", async () => {
    const repository = createRepository();
    const invalid = { ...sampleSaveGame, airline: { ...sampleSaveGame.airline, name: "" } };

    await expect(repository.create(invalid as SaveGame)).rejects.toBeInstanceOf(SaveEnvelopeError);
    expect(await repository.list()).toEqual([]);
  });
});

describe("IndexedDB save metadata store and schema v2", () => {
  it("creates saves and save_metadata stores at schema version 2 on a fresh database", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-fresh-v2";
    const repository = createIndexedDbSaveRepository({ factory, databaseName });

    expect(await repository.list()).toEqual([]);

    const db = await openCurrentDatabase(factory, databaseName);
    expect(db.version).toBe(2);
    expect(Array.from(db.objectStoreNames).sort()).toEqual(["save_metadata", "saves"]);
    db.close();
  });

  it("migrates valid v1 saves into save_metadata while preserving damaged records without corrupt metadata", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-v1-to-v2-upgrade";
    const validSave = structuredClone(sampleSaveGame);
    const corruptId = "save:corrupt-record" as SaveId;
    const futureId = "save:future-record" as SaveId;
    const futureRaw = JSON.stringify({
      formatVersion: CURRENT_FORMAT_VERSION + 1,
      savedAt: "2026-05-11T08:00:00.000Z",
      revision: 4,
      game: validSave
    });

    const v1 = await openDatabase(factory, databaseName);
    const seedTx = v1.transaction("saves", "readwrite");
    const savesStore = seedTx.objectStore("saves");
    savesStore.put({
      id: validSave.id,
      envelope: JSON.stringify({
        formatVersion: CURRENT_FORMAT_VERSION,
        savedAt: "2026-05-12T10:00:00.000Z",
        revision: 3,
        game: validSave
      })
    });
    savesStore.put({ id: corruptId, envelope: "{" });
    savesStore.put({ id: futureId, envelope: futureRaw });
    await transactionDone(seedTx);
    v1.close();

    const repository = createIndexedDbSaveRepository({ factory, databaseName });
    const loaded = await repository.getById(validSave.id);
    expect(loaded.ok && loaded.value.id).toBe(validSave.id);

    const v2 = await openCurrentDatabase(factory, databaseName);
    expect(v2.version).toBe(2);
    const verifyTx = v2.transaction(["saves", "save_metadata"], "readonly");
    const migratedMetadata = (await requestDone(
      verifyTx.objectStore("save_metadata").getAll()
    )) as SaveMetadata[];
    expect(migratedMetadata).toEqual([
      {
        id: validSave.id,
        name: validSave.airline.name,
        formatVersion: CURRENT_FORMAT_VERSION,
        createdAt: validSave.simulationConfig.createdAt,
        updatedAt: "2026-05-12T10:00:00.000Z",
        revision: 3
      }
    ]);
    expect(await requestDone(verifyTx.objectStore("saves").get(corruptId))).toEqual({
      id: corruptId,
      envelope: "{"
    });
    expect(await requestDone(verifyTx.objectStore("saves").get(futureId))).toEqual({
      id: futureId,
      envelope: futureRaw
    });
    v2.close();

    await expect(repository.list()).rejects.toMatchObject({ code: "corrupt-data" });
  });

  it("does not call openSaveEnvelope() or read full envelopes from saves during list() and replace() on migrated saves", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-no-decode-regression";

    const v1 = await openDatabase(factory, databaseName);
    const seedTx = v1.transaction("saves", "readwrite");
    seedTx.objectStore("saves").put({
      id: sampleSaveGame.id,
      envelope: JSON.stringify({
        formatVersion: CURRENT_FORMAT_VERSION,
        savedAt: sampleSaveGame.simulationConfig.createdAt,
        revision: 1,
        game: sampleSaveGame
      })
    });
    await transactionDone(seedTx);
    v1.close();

    const repository = createIndexedDbSaveRepository({ factory, databaseName });
    // Trigger schema v2 upgrade and backfill first.
    expect((await repository.list())[0]?.id).toBe(sampleSaveGame.id);

    const openSpy = vi.mocked(shared.openSaveEnvelope);
    openSpy.mockClear();

    const originalGet = IDBObjectStore.prototype.get;
    const originalGetAll = IDBObjectStore.prototype.getAll;
    const savesReads: string[] = [];
    const getSpy = vi.spyOn(IDBObjectStore.prototype, "get").mockImplementation(function (
      this: IDBObjectStore,
      query
    ) {
      if (this.name === "saves") savesReads.push(`get:${String(query)}`);
      return originalGet.call(this, query);
    });
    const getAllSpy = vi.spyOn(IDBObjectStore.prototype, "getAll").mockImplementation(function (
      this: IDBObjectStore,
      query,
      count
    ) {
      if (this.name === "saves") savesReads.push("getAll");
      return originalGetAll.call(this, query, count);
    });

    try {
      const listed = await repository.list();
      expect(listed).toEqual([
        {
          id: sampleSaveGame.id,
          name: sampleSaveGame.airline.name,
          formatVersion: CURRENT_FORMAT_VERSION,
          createdAt: sampleSaveGame.simulationConfig.createdAt,
          updatedAt: sampleSaveGame.simulationConfig.createdAt,
          revision: 1
        }
      ]);
      expect(openSpy).not.toHaveBeenCalled();
      expect(savesReads).toEqual([]);

      const replacement = structuredClone(sampleSaveGame);
      replacement.airline.name = "Updated Regional";

      expect(await repository.replace(replacement, 99)).toEqual({
        ok: false,
        error: "revision-conflict"
      });
      expect(openSpy).not.toHaveBeenCalled();
      expect(savesReads).toEqual([]);

      const replaced = await repository.replace(replacement, 1);
      expect(replaced.ok && replaced.value.airline.name).toBe("Updated Regional");
      expect(openSpy).not.toHaveBeenCalled();
      expect(savesReads).toEqual([]);

      const updatedList = await repository.list();
      expect(updatedList[0]).toMatchObject({
        id: sampleSaveGame.id,
        name: "Updated Regional",
        revision: 2
      });
      expect(openSpy).not.toHaveBeenCalled();
      expect(savesReads).toEqual([]);
    } finally {
      getSpy.mockRestore();
      getAllSpy.mockRestore();
    }
  });

  it("falls back to saves when a valid save has no save_metadata entry", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-unindexed-fallback";
    const repository = createIndexedDbSaveRepository({ factory, databaseName });
    expect(await repository.list()).toEqual([]);

    const db = await openCurrentDatabase(factory, databaseName);
    const tx = db.transaction("saves", "readwrite");
    tx.objectStore("saves").put({
      id: sampleSaveGame.id,
      envelope: JSON.stringify({
        formatVersion: CURRENT_FORMAT_VERSION,
        savedAt: sampleSaveGame.simulationConfig.createdAt,
        revision: 2,
        game: sampleSaveGame
      })
    });
    await transactionDone(tx);
    db.close();

    const listed = await repository.list();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.revision).toBe(2);

    const replacement = structuredClone(sampleSaveGame);
    replacement.airline.name = "Reindexed Airline";
    const replaced = await repository.replace(replacement, 2);
    expect(replaced.ok).toBe(true);

    const openSpy = vi.mocked(shared.openSaveEnvelope);
    openSpy.mockClear();
    const listedAfter = await repository.list();
    expect(listedAfter[0]).toMatchObject({ name: "Reindexed Airline", revision: 3 });
    expect(openSpy).not.toHaveBeenCalled();
  });

  it("removes both saves and save_metadata entries on delete and aborts atomically on write failure", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-atomic-dual-store";
    const repository = createIndexedDbSaveRepository({ factory, databaseName });

    await repository.create(sampleSaveGame);
    expect(await repository.delete(sampleSaveGame.id)).toEqual({ ok: true });

    const db = await openCurrentDatabase(factory, databaseName);
    const verifyTx = db.transaction(["saves", "save_metadata"], "readonly");
    expect(await requestDone(verifyTx.objectStore("saves").getAll())).toEqual([]);
    expect(await requestDone(verifyTx.objectStore("save_metadata").getAll())).toEqual([]);
    db.close();

    const originalPut = IDBObjectStore.prototype.put;
    const putSpy = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (
      this: IDBObjectStore,
      value,
      key
    ) {
      if (this.name === "save_metadata") {
        throw new Error("metadata write failed");
      }
      return originalPut.call(this, value, key);
    });

    try {
      await expect(repository.create(sampleSaveGame)).rejects.toThrow("metadata write failed");
    } finally {
      putSpy.mockRestore();
    }

    expect(await repository.getById(sampleSaveGame.id)).toEqual({ ok: false, error: "not-found" });
    expect(await repository.list()).toEqual([]);
  });

  it("returns detached SaveGame objects without calling structuredClone()", async () => {
    const repository = createRepository();
    const input = structuredClone(sampleSaveGame);
    const replacement = structuredClone(sampleSaveGame);
    replacement.airline.name = "Replaced Airline";

    const cloneSpy = vi.spyOn(globalThis, "structuredClone");
    try {
      const created = await repository.create(input);
      expect(created.ok).toBe(true);
      if (!created.ok) return;
      input.airline.name = "Mutated input";
      created.value.airline.name = "Mutated create output";

      const loaded = await repository.getById(sampleSaveGame.id);
      expect(loaded.ok).toBe(true);
      if (!loaded.ok) return;
      expect(loaded.value.airline.name).toBe(sampleSaveGame.airline.name);
      loaded.value.airline.name = "Mutated getById output";

      const replaced = await repository.replace(replacement, 1);
      expect(replaced.ok).toBe(true);
      if (!replaced.ok) return;
      replacement.airline.name = "Mutated replacement input";
      replaced.value.airline.name = "Mutated replace output";

      const loadedAfterReplace = await repository.getById(sampleSaveGame.id);
      expect(loadedAfterReplace.ok && loadedAfterReplace.value.airline.name).toBe(
        "Replaced Airline"
      );
      const saveGameClones = cloneSpy.mock.calls.filter(
        ([arg]) => typeof arg === "object" && arg !== null && "airline" in arg
      );
      expect(saveGameClones).toEqual([]);
    } finally {
      cloneSpy.mockRestore();
    }
  });

  it("closes stale connections cleanly on versionchange so another tab can upgrade", async () => {
    const factory = new IDBFactory();
    const databaseName = "save-versionchange";
    const repository = createIndexedDbSaveRepository({ factory, databaseName });

    await repository.create(sampleSaveGame);

    let blocked = false;
    const upgraded = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open(databaseName, 3);
      request.onblocked = () => {
        blocked = true;
        reject(new Error("Upgrade to v3 was blocked by stale connection."));
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    expect(blocked).toBe(false);
    expect(upgraded.version).toBe(3);
    upgraded.close();
  });

  it("keeps list() and replace() revision checks fast and independent of transactionHistory size", async () => {
    const smallRepo = createRepository();
    const largeRepo = createRepository();

    const smallSave = makeSaveWithTransactions("save:small-bench" as SaveId, 0);
    const largeSave = makeSaveWithTransactions("save:large-bench" as SaveId, 2000);

    await smallRepo.create(smallSave);
    await largeRepo.create(largeSave);

    const openSpy = vi.mocked(shared.openSaveEnvelope);
    openSpy.mockClear();

    const iterations = 10;
    const smallListStart = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      await smallRepo.list();
    }
    const smallListMs = (performance.now() - smallListStart) / iterations;

    const largeListStart = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      await largeRepo.list();
    }
    const largeListMs = (performance.now() - largeListStart) / iterations;

    const largeConflictStart = performance.now();
    for (let i = 0; i < iterations; i += 1) {
      const result = await largeRepo.replace(largeSave, 999);
      expect(result).toEqual({ ok: false, error: "revision-conflict" });
    }
    const largeConflictMs = (performance.now() - largeConflictStart) / iterations;

    expect(openSpy).not.toHaveBeenCalled();
    // Metadata reads stay well below full-payload decode latency regardless of transaction count.
    expect(largeListMs).toBeLessThan(Math.max(smallListMs * 10, 25));
    expect(largeConflictMs).toBeLessThan(25);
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

function openCurrentDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = factory.open(name);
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
