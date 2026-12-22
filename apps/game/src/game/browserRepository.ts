import { createCompactSaveRepository } from "@airline-career-sim/game-core";
import { createIndexedDbSaveRepository } from "@airline-career-sim/save-browser";
import type { SaveRepository } from "@airline-career-sim/shared";

/**
 * Creates a save repository facade that opens IndexedDB only on first use. This keeps static
 * rendering and tests from touching the browser database until a save operation runs.
 *
 * @returns Save repository backed by the browser IndexedDB repository.
 */
export function createBrowserSaveRepository(): SaveRepository {
  let repository: SaveRepository | null = null;
  const resolve = (): SaveRepository => {
    if (!repository) {
      if (typeof indexedDB === "undefined") {
        throw new Error("Browser save storage is not available in this environment.");
      }
      repository = createCompactSaveRepository(
        createIndexedDbSaveRepository({ factory: indexedDB })
      );
    }
    return repository;
  };
  return {
    async create(save) {
      return resolve().create(save);
    },
    async getById(saveId) {
      return resolve().getById(saveId);
    },
    async list() {
      return resolve().list();
    },
    async replace(save, expectedRevision) {
      return resolve().replace(save, expectedRevision);
    },
    async delete(saveId) {
      return resolve().delete(saveId);
    }
  };
}
