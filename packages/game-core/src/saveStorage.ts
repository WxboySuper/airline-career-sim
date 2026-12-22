import { reviewedSaveAirports } from "@airline-career-sim/game-data";
import type {
  CuratedAirport,
  SaveCreateResult,
  SaveGame,
  SaveLoadResult,
  SaveReplaceResult,
  SaveRepository
} from "@airline-career-sim/shared";

/**
 * Serializes a value to JSON with object keys in sorted order, so two records with the same
 * fields compare equal even when a parser has reordered their keys.
 *
 * @param value - Value to serialize.
 * @returns A canonical JSON string.
 */
function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, nested: unknown) => {
    if (nested === null || typeof nested !== "object" || Array.isArray(nested)) return nested;
    return Object.fromEntries(
      Object.entries(nested).sort(([left], [right]) => left.localeCompare(right))
    );
  });
}

/** Canonical JSON of each catalog airport record, keyed by airport ID. */
const catalogCanonicalById = new Map<string, string>(
  reviewedSaveAirports.map((airport) => [airport.id, canonicalJson(airport)])
);

/**
 * True when an embedded airport record has the same fields and values as the catalog record
 * with the same ID. A record that differs in any value is kept rather than dropped.
 *
 * @param airport - Airport record embedded in a save.
 * @returns Whether the catalog can rebuild this record exactly.
 */
function matchesCatalog(airport: CuratedAirport): boolean {
  return catalogCanonicalById.get(airport.id) === canonicalJson(airport);
}

/**
 * Removes airport records the catalog can rebuild, so a stored career stays small. Airports
 * that differ from the catalog are kept, so nothing the player depends on is lost.
 *
 * @param save - Career with its full airport list.
 * @returns A copy of the career without catalog-identical airport records.
 */
export function compactSaveForStorage(save: SaveGame): SaveGame {
  return { ...save, airports: save.airports.filter((airport) => !matchesCatalog(airport)) };
}

/**
 * Adds back catalog records for every airport the career knows or can unlock that is not
 * already embedded. Records embedded in the save are kept as they are, so legacy saves that
 * carry their own airports load unchanged.
 *
 * @param save - Career as stored, possibly compacted or from before the catalog existed.
 * @returns A career whose airport list covers every known and unlocked airport.
 */
export function rehydrateSave(save: SaveGame): SaveGame {
  const present = new Set(save.airports.map((airport) => airport.id));
  const needed = new Set([...save.knownAirportIds, ...save.unlockedAirportIds]);
  const missing = reviewedSaveAirports.filter(
    (airport) => needed.has(airport.id) && !present.has(airport.id)
  );
  return missing.length === 0 ? save : { ...save, airports: [...save.airports, ...missing] };
}

/**
 * Applies rehydration to a successful repository result and passes failures through.
 *
 * @param result - Result from the wrapped repository.
 * @returns The same result, with a complete career when it succeeded.
 */
function rehydrateResult(result: SaveLoadResult): SaveLoadResult {
  return result.ok ? { ok: true, value: rehydrateSave(result.value) } : result;
}

/**
 * Wraps a save repository so that it stores compact careers and returns complete ones. Every
 * save path uses this wrapper: the browser store, the desktop app and the development server.
 *
 * @param inner - Repository that stores the compact careers.
 * @returns A repository with the same operations and results, backed by compact storage.
 */
export function createCompactSaveRepository(inner: SaveRepository): SaveRepository {
  return {
    async create(save): Promise<SaveCreateResult> {
      return rehydrateResult(await inner.create(compactSaveForStorage(save)));
    },
    async getById(saveId): Promise<SaveLoadResult> {
      return rehydrateResult(await inner.getById(saveId));
    },
    list() {
      return inner.list();
    },
    async replace(save, expectedRevision): Promise<SaveReplaceResult> {
      return rehydrateResult(await inner.replace(compactSaveForStorage(save), expectedRevision));
    },
    delete(saveId) {
      return inner.delete(saveId);
    }
  };
}
