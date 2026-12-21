import {
  CURRENT_FORMAT_VERSION,
  createSaveEnvelope,
  openSaveEnvelope
} from "@airline-career-sim/shared";
import type {
  OpenedSaveEnvelope,
  SaveGame,
  SaveId,
  SaveMetadata,
  SaveRepository
} from "@airline-career-sim/shared";

/** Configuration for the browser IndexedDB save repository. */
export interface IndexedDbSaveRepositoryOptions {
  /** IndexedDB factory. Defaults to the browser's global factory. */
  factory?: IDBFactory;
  /** Database name used to isolate a game's local saves. */
  databaseName?: string;
}

interface StoredSave {
  id: SaveId;
  envelope: string;
}

const DATABASE_VERSION = 2;
const STORE_NAME = "saves";
const METADATA_STORE_NAME = "save_metadata";

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction aborted."));
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed."));
  });
}

function abortTransaction(transaction: IDBTransaction): void {
  try {
    transaction.abort();
  } catch {
    // Transaction already completed or aborted.
  }
}

function metadataFromEnvelope(envelope: OpenedSaveEnvelope): SaveMetadata {
  return {
    id: envelope.game.id,
    name: envelope.game.airline.name,
    formatVersion: envelope.formatVersion,
    createdAt: envelope.game.simulationConfig.createdAt,
    updatedAt: envelope.savedAt,
    revision: envelope.revision ?? 1
  };
}

function metadataFrom(raw: string): SaveMetadata {
  return metadataFromEnvelope(openSaveEnvelope(raw));
}

function unwrapSave(raw: string): SaveGame {
  return openSaveEnvelope(raw).game;
}

function backfillMetadata(savesStore: IDBObjectStore, metadataStore: IDBObjectStore): void {
  const getAllRequest = savesStore.getAll() as IDBRequest<StoredSave[]>;
  getAllRequest.onsuccess = () => {
    for (const record of getAllRequest.result) {
      try {
        metadataStore.put(metadataFrom(record.envelope));
      } catch {
        // Leave damaged or unsupported envelopes intact in `saves` without corrupt metadata.
      }
    }
  };
}

/** Creates a browser-local SaveRepository backed by one IndexedDB envelope per save id. */
export function createIndexedDbSaveRepository(
  options: IndexedDbSaveRepositoryOptions = {}
): SaveRepository {
  const factory = options.factory ?? indexedDB;
  const databaseName = options.databaseName ?? "airline-career-sim-saves";
  let databasePromise: Promise<IDBDatabase> | undefined;

  const database = (): Promise<IDBDatabase> => {
    if (databasePromise) return databasePromise;
    databasePromise = new Promise((resolve, reject) => {
      const request = factory.open(databaseName, DATABASE_VERSION);
      request.onupgradeneeded = (event) => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(METADATA_STORE_NAME)) {
          const metadataStore = db.createObjectStore(METADATA_STORE_NAME, { keyPath: "id" });
          if (event.oldVersion > 0 && request.transaction) {
            backfillMetadata(request.transaction.objectStore(STORE_NAME), metadataStore);
          }
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          databasePromise = undefined;
        };
        resolve(db);
      };
      request.onerror = () => {
        databasePromise = undefined;
        reject(request.error ?? new Error("Could not open save database."));
      };
      request.onblocked = () => {
        databasePromise = undefined;
        reject(new Error("Opening the save database was blocked."));
      };
    });
    return databasePromise;
  };

  const read = async (id: SaveId): Promise<StoredSave | undefined> => {
    const db = await database();
    const tx = db.transaction(STORE_NAME, "readonly");
    const done = transactionComplete(tx);
    const result = await requestResult(
      tx.objectStore(STORE_NAME).get(id) as IDBRequest<StoredSave | undefined>
    );
    await done;
    return result;
  };

  return {
    async create(save) {
      const envelope = createSaveEnvelope(save, {
        savedAt: save.simulationConfig.createdAt,
        revision: 1
      });
      const metadata = metadataFromEnvelope(envelope);
      const db = await database();
      const tx = db.transaction([STORE_NAME, METADATA_STORE_NAME], "readwrite");
      const done = transactionComplete(tx);
      try {
        await requestResult(
          tx.objectStore(STORE_NAME).add({
            id: save.id,
            envelope: JSON.stringify(envelope)
          } satisfies StoredSave)
        );
        await requestResult(tx.objectStore(METADATA_STORE_NAME).put(metadata));
        await done;
        return { ok: true, value: envelope.game };
      } catch (error) {
        abortTransaction(tx);
        await done.catch(() => undefined);
        if (error instanceof DOMException && error.name === "ConstraintError") {
          return { ok: false, error: "duplicate-id" };
        }
        throw error;
      }
    },
    async getById(saveId) {
      const record = await read(saveId);
      return record
        ? { ok: true, value: unwrapSave(record.envelope) }
        : { ok: false, error: "not-found" };
    },
    async list() {
      const db = await database();
      const tx = db.transaction([STORE_NAME, METADATA_STORE_NAME], "readonly");
      const done = transactionComplete(tx);
      const savesStore = tx.objectStore(STORE_NAME);
      const metadataStore = tx.objectStore(METADATA_STORE_NAME);
      const [metadataRecords, saveKeys] = await Promise.all([
        requestResult(metadataStore.getAll() as IDBRequest<SaveMetadata[]>),
        requestResult(savesStore.getAllKeys())
      ]);
      const indexedIds = new Set<IDBValidKey>(metadataRecords.map((entry) => entry.id));
      const unindexedKeys = saveKeys.filter((id) => !indexedIds.has(id));
      if (unindexedKeys.length === 0) {
        await done;
        return metadataRecords;
      }
      const unindexedRecords = await Promise.all(
        unindexedKeys.map((id) =>
          requestResult(savesStore.get(id) as IDBRequest<StoredSave | undefined>)
        )
      );
      await done;
      const results = [...metadataRecords];
      for (const record of unindexedRecords) {
        if (record) {
          results.push(metadataFrom(record.envelope));
        }
      }
      return results;
    },
    async replace(save, expectedRevision) {
      const db = await database();
      const tx = db.transaction([STORE_NAME, METADATA_STORE_NAME], "readwrite");
      const done = transactionComplete(tx);
      const savesStore = tx.objectStore(STORE_NAME);
      const metadataStore = tx.objectStore(METADATA_STORE_NAME);
      try {
        const existingMetadata = await requestResult(
          metadataStore.get(save.id) as IDBRequest<SaveMetadata | undefined>
        );
        let revision: number;
        if (existingMetadata) {
          revision = existingMetadata.revision;
        } else {
          const record = await requestResult(
            savesStore.get(save.id) as IDBRequest<StoredSave | undefined>
          );
          if (!record) {
            abortTransaction(tx);
            await done.catch(() => undefined);
            return { ok: false, error: "not-found" };
          }
          const existing = openSaveEnvelope(record.envelope);
          revision = existing.revision ?? 1;
        }
        if (expectedRevision !== undefined && expectedRevision !== revision) {
          abortTransaction(tx);
          await done.catch(() => undefined);
          return { ok: false, error: "revision-conflict" };
        }
        const next = createSaveEnvelope(save, {
          savedAt: new Date().toISOString(),
          revision: revision + 1
        });
        await requestResult(
          savesStore.put({ id: save.id, envelope: JSON.stringify(next) } satisfies StoredSave)
        );
        await requestResult(metadataStore.put(metadataFromEnvelope(next)));
        await done;
        return { ok: true, value: next.game };
      } catch (error) {
        abortTransaction(tx);
        await done.catch(() => undefined);
        throw error;
      }
    },
    async delete(saveId) {
      const db = await database();
      const tx = db.transaction([STORE_NAME, METADATA_STORE_NAME], "readwrite");
      const done = transactionComplete(tx);
      const savesStore = tx.objectStore(STORE_NAME);
      const metadataStore = tx.objectStore(METADATA_STORE_NAME);
      const record = await requestResult(
        savesStore.get(saveId) as IDBRequest<StoredSave | undefined>
      );
      if (!record) {
        abortTransaction(tx);
        await done.catch(() => undefined);
        return { ok: false, error: "not-found" };
      }
      // Validate before deletion so unsupported or damaged records remain recoverable.
      unwrapSave(record.envelope);
      await requestResult(savesStore.delete(saveId));
      await requestResult(metadataStore.delete(saveId));
      await done;
      return { ok: true };
    }
  };
}

export { CURRENT_FORMAT_VERSION };
