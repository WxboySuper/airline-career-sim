import {
  CURRENT_FORMAT_VERSION,
  createSaveEnvelope,
  openSaveEnvelope
} from "@airline-career-sim/shared";
import type { SaveGame, SaveId, SaveMetadata, SaveRepository } from "@airline-career-sim/shared";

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

const STORE_NAME = "saves";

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

function metadataFrom(raw: string): SaveMetadata {
  const envelope = openSaveEnvelope(raw);
  return {
    id: envelope.game.id,
    name: envelope.game.airline.name,
    formatVersion: envelope.formatVersion,
    createdAt: envelope.game.simulationConfig.createdAt,
    updatedAt: envelope.savedAt,
    revision: envelope.revision ?? 1
  };
}

function unwrapSave(raw: string): SaveGame {
  return openSaveEnvelope(raw).game;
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
      const request = factory.open(databaseName, 1);
      request.onupgradeneeded = () =>
        request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error("Could not open save database."));
      request.onblocked = () => reject(new Error("Opening the save database was blocked."));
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
      const db = await database();
      const tx = db.transaction(STORE_NAME, "readwrite");
      const done = transactionComplete(tx);
      try {
        await requestResult(
          tx.objectStore(STORE_NAME).add({
            id: save.id,
            envelope: JSON.stringify(envelope)
          } satisfies StoredSave)
        );
        await done;
        return { ok: true, value: structuredClone(envelope.game) };
      } catch (error) {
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
        ? { ok: true, value: structuredClone(unwrapSave(record.envelope)) }
        : { ok: false, error: "not-found" };
    },
    async list() {
      const db = await database();
      const tx = db.transaction(STORE_NAME, "readonly");
      const done = transactionComplete(tx);
      const records = await requestResult(
        tx.objectStore(STORE_NAME).getAll() as IDBRequest<StoredSave[]>
      );
      await done;
      return records.map(({ envelope }) => metadataFrom(envelope));
    },
    async replace(save, expectedRevision) {
      const db = await database();
      const tx = db.transaction(STORE_NAME, "readwrite");
      const done = transactionComplete(tx);
      const store = tx.objectStore(STORE_NAME);
      try {
        const record = await requestResult(
          store.get(save.id) as IDBRequest<StoredSave | undefined>
        );
        if (!record) {
          tx.abort();
          await done.catch(() => undefined);
          return { ok: false, error: "not-found" };
        }
        const existing = openSaveEnvelope(record.envelope);
        const revision = existing.revision ?? 1;
        if (expectedRevision !== undefined && expectedRevision !== revision) {
          tx.abort();
          await done.catch(() => undefined);
          return { ok: false, error: "revision-conflict" };
        }
        const next = createSaveEnvelope(save, {
          savedAt: new Date().toISOString(),
          revision: revision + 1
        });
        await requestResult(
          store.put({ id: save.id, envelope: JSON.stringify(next) } satisfies StoredSave)
        );
        await done;
        return { ok: true, value: structuredClone(next.game) };
      } catch (error) {
        await done;
        throw error;
      }
    },
    async delete(saveId) {
      const db = await database();
      const tx = db.transaction(STORE_NAME, "readwrite");
      const done = transactionComplete(tx);
      const store = tx.objectStore(STORE_NAME);
      const record = await requestResult(store.get(saveId) as IDBRequest<StoredSave | undefined>);
      if (!record) {
        tx.abort();
        await done.catch(() => undefined);
        return { ok: false, error: "not-found" };
      }
      // Validate before deletion so unsupported or damaged records remain recoverable.
      unwrapSave(record.envelope);
      await requestResult(store.delete(saveId));
      await done;
      return { ok: true };
    }
  };
}

export { CURRENT_FORMAT_VERSION };
