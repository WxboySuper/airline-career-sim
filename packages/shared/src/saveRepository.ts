import type { SaveGame, SaveId } from "./index";
import { CURRENT_FORMAT_VERSION } from "./saveEnvelope";

/** Metadata returned by save repositories without loading the save payload. */
export interface SaveMetadata {
  /** Stable save identifier. */
  id: SaveId;
  /** Airline name shown in save selection. */
  name: string;
  /** Version of the stored save format. */
  formatVersion: number;
  /** ISO timestamp when the save was created. */
  createdAt: string;
  /** ISO timestamp when the save was last replaced. */
  updatedAt: string;
  /** Monotonically increasing revision, starting at one. */
  revision: number;
}

/** A successful repository operation containing a value. */
export interface SaveRepositorySuccess<TValue> {
  /** Indicates that the operation succeeded. */
  ok: true;
  /** Value returned by the operation. */
  value: TValue;
}

/** A repository operation failure with a stable machine-readable code. */
export interface SaveRepositoryFailure {
  /** Indicates that the operation failed. */
  ok: false;
  /** Failure category. */
  error: "not-found" | "duplicate-id" | "revision-conflict";
}

/** Result returned when a save cannot be created, loaded, replaced, or deleted. */
export type SaveRepositoryError = SaveRepositoryFailure;

/** Result of creating a save. */
export type SaveCreateResult = SaveRepositorySuccess<SaveGame> | SaveRepositoryFailure;

/** Result of loading a save. */
export type SaveLoadResult = SaveRepositorySuccess<SaveGame> | SaveRepositoryFailure;

/** Result of replacing a save. */
export type SaveReplaceResult = SaveRepositorySuccess<SaveGame> | SaveRepositoryFailure;

/** Result of deleting a save. */
export type SaveDeleteResult = { ok: true } | SaveRepositoryFailure;

/** Backend-neutral asynchronous operations for stored airline saves. */
export interface SaveRepository {
  /**
   * Stores a new save unless its identifier already exists.
   * @param save - Save payload to store.
   * @returns The stored save or a duplicate identifier failure.
   */
  create(save: SaveGame): Promise<SaveCreateResult>;

  /**
   * Loads a save by identifier.
   * @param saveId - Identifier of the requested save.
   * @returns The save or a not-found failure.
   */
  getById(saveId: SaveId): Promise<SaveLoadResult>;

  /**
   * Lists save metadata without loading save payloads.
   * @returns Metadata for every stored save.
   */
  list(): Promise<SaveMetadata[]>;

  /**
   * Replaces an existing save and increments its revision.
   * @param save - Replacement payload.
   * @param expectedRevision - Optional revision required for the replacement.
   * @returns The stored save or a not-found or revision-conflict failure.
   */
  replace(save: SaveGame, expectedRevision?: number): Promise<SaveReplaceResult>;

  /**
   * Deletes a save by identifier.
   * @param saveId - Identifier of the save to delete.
   * @returns Success or a not-found failure.
   */
  delete(saveId: SaveId): Promise<SaveDeleteResult>;
}

/** Creates an in-memory save repository with detached values and revision checks. */
export function createInMemorySaveRepository(): SaveRepository {
  const saves = new Map<SaveId, { data: SaveGame; metadata: SaveMetadata }>();
  const clone = (save: SaveGame): SaveGame => structuredClone(save);

  return {
    async create(save) {
      if (saves.has(save.id)) return { ok: false, error: "duplicate-id" };
      const data = clone(save);
      const metadata: SaveMetadata = {
        id: data.id,
        name: data.airline.name,
        formatVersion: CURRENT_FORMAT_VERSION,
        createdAt: data.simulationConfig.createdAt,
        updatedAt: data.simulationConfig.createdAt,
        revision: 1
      };
      saves.set(data.id, { data, metadata });
      return { ok: true, value: clone(data) };
    },
    async getById(saveId) {
      const record = saves.get(saveId);
      return record ? { ok: true, value: clone(record.data) } : { ok: false, error: "not-found" };
    },
    async list() {
      return [...saves.values()].map(({ metadata }) => structuredClone(metadata));
    },
    async replace(save, expectedRevision) {
      const existing = saves.get(save.id);
      if (!existing) return { ok: false, error: "not-found" };
      if (expectedRevision !== undefined && existing.metadata.revision !== expectedRevision) {
        return { ok: false, error: "revision-conflict" };
      }
      const data = clone(save);
      const metadata: SaveMetadata = {
        ...existing.metadata,
        name: data.airline.name,
        updatedAt: new Date().toISOString(),
        revision: existing.metadata.revision + 1
      };
      saves.set(data.id, { data, metadata });
      return { ok: true, value: clone(data) };
    },
    async delete(saveId) {
      if (!saves.delete(saveId)) return { ok: false, error: "not-found" };
      return { ok: true };
    }
  };
}
