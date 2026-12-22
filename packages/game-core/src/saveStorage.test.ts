import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { aircraftTypes } from "@airline-career-sim/game-data";
import {
  type AircraftTypeId,
  type AirportId,
  type SaveGame,
  type UserId,
  createInMemorySaveRepository,
  saveGameSchema
} from "@airline-career-sim/shared";

import { createNewAirlineSave, validateSaveGameRelationships } from "./index";
import { compactSaveForStorage, createCompactSaveRepository, rehydrateSave } from "./saveStorage";

/** Stored saves must stay well under the 1 MiB request limit and the browser storage budget. */
const MAX_STORED_SAVE_BYTES = 200 * 1024;

const starterAircraftTypeId = aircraftTypes.find((type) => type.starterAircraft)?.id as
  AircraftTypeId | undefined;

/** A new career started from the default starting airport. */
const newCareer = (): SaveGame =>
  createNewAirlineSave({
    userId: "user:save-storage-test" as UserId,
    airlineName: "Storage Test Air",
    founderName: "Riley Chen",
    airlineCode: "STA",
    starterAircraftTypeId,
    simulationPaceId: "standard" as const,
    difficulty: "standard" as const,
    createdAt: "2026-05-04T08:00:00.000Z",
    currentGameTime: "2026-05-04T08:00:00.000Z"
  });

/** Size of a value once serialized to JSON, in bytes. */
const serializedBytes = (value: unknown): number =>
  new TextEncoder().encode(JSON.stringify(value)).length;

/** Unwraps a successful repository result or fails the test with a clear message. */
const expectOk = <T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> => {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error("Repository operation failed.");
  return result as Extract<T, { ok: true }>;
};

describe("stored career size", () => {
  it("stores a new career in under 200 KB", async () => {
    const inner = createInMemorySaveRepository();
    const repository = createCompactSaveRepository(inner);
    const save = newCareer();

    await repository.create(save);
    const stored = expectOk(await inner.getById(save.id));

    expect(serializedBytes(stored.value)).toBeLessThan(MAX_STORED_SAVE_BYTES);
  });

  it("stores a replaced career in under 200 KB", async () => {
    const inner = createInMemorySaveRepository();
    const repository = createCompactSaveRepository(inner);
    const save = newCareer();
    await repository.create(save);

    await repository.replace(save);
    const stored = expectOk(await inner.getById(save.id));

    expect(serializedBytes(stored.value)).toBeLessThan(MAX_STORED_SAVE_BYTES);
  });
});

describe("compacting and rehydrating careers", () => {
  it("drops airport records that the catalog can rebuild", () => {
    expect(compactSaveForStorage(newCareer()).airports).toEqual([]);
  });

  it("gives back the same career the player created", async () => {
    const repository = createCompactSaveRepository(createInMemorySaveRepository());
    const save = newCareer();
    await repository.create(save);

    const loaded = expectOk(await repository.getById(save.id));

    expect(loaded.value).toEqual(save);
    expect(validateSaveGameRelationships(loaded.value)).toEqual([]);
  });

  it("keeps an airport record that differs from the catalog", () => {
    const save = newCareer();
    const [edited] = save.airports.filter((airport) => airport.id === "airport:kccy");
    if (!edited) throw new Error("Expected KCCY in the new career.");
    const changed: SaveGame = {
      ...save,
      airports: save.airports.map((airport) =>
        airport.id === edited.id
          ? { ...airport, hasCommercialService: !airport.hasCommercialService }
          : airport
      )
    };

    const kept = compactSaveForStorage(changed).airports.map((airport) => airport.id);

    expect(kept).toEqual([edited.id]);
  });

  it("rebuilds the airports of a compacted career from the catalog", () => {
    const save = newCareer();

    expect(rehydrateSave(compactSaveForStorage(save))).toEqual(save);
  });

  it("writes the replacement career compact and returns it in full", async () => {
    const inner = createInMemorySaveRepository();
    const repository = createCompactSaveRepository(inner);
    const save = newCareer();
    await repository.create(save);
    const renamed: SaveGame = { ...save, airline: { ...save.airline, name: "Renamed Air" } };

    const replaced = expectOk(await repository.replace(renamed));
    const stored = expectOk(await inner.getById(save.id));

    expect(replaced.value.airline.name).toBe("Renamed Air");
    expect(replaced.value.airports).toHaveLength(save.airports.length);
    expect(stored.value.airports).toEqual([]);
  });
});

describe("careers saved with embedded airports", () => {
  const legacyKaloSave = saveGameSchema.parse(
    JSON.parse(
      readFileSync(new URL("./fixtures/legacy-kalo-save.json", import.meta.url), "utf8")
    ) as unknown
  );

  it("loads a legacy save and keeps the airports it embeds", () => {
    const loaded = rehydrateSave(legacyKaloSave);

    for (const embedded of legacyKaloSave.airports) {
      expect(loaded.airports).toContainEqual(embedded);
    }
    expect(validateSaveGameRelationships(loaded)).toEqual([]);
  });

  it("loads a legacy save through the repository", async () => {
    const repository = createCompactSaveRepository(createInMemorySaveRepository());
    await repository.create(legacyKaloSave);

    const loaded = expectOk(await repository.getById(legacyKaloSave.id));

    expect(validateSaveGameRelationships(loaded.value)).toEqual([]);
    expect(loaded.value.airports.map((airport) => airport.id)).toContain(
      "airport:kalo" as AirportId
    );
  });
});

describe("passing repository results through", () => {
  it("reports a career that was never stored as not found", async () => {
    const repository = createCompactSaveRepository(createInMemorySaveRepository());

    expect(await repository.getById(newCareer().id)).toEqual({ ok: false, error: "not-found" });
  });

  it("refuses to create a career twice and keeps the first one", async () => {
    const repository = createCompactSaveRepository(createInMemorySaveRepository());
    const save = newCareer();
    await repository.create(save);

    expect(await repository.create(save)).toEqual({ ok: false, error: "duplicate-id" });
  });

  it("refuses to replace a career that was never stored", async () => {
    const repository = createCompactSaveRepository(createInMemorySaveRepository());

    expect(await repository.replace(newCareer())).toEqual({ ok: false, error: "not-found" });
  });

  it("lists and deletes careers through the wrapper", async () => {
    const repository = createCompactSaveRepository(createInMemorySaveRepository());
    const save = newCareer();
    await repository.create(save);

    expect((await repository.list()).map((metadata) => metadata.id)).toEqual([save.id]);
    expect(await repository.delete(save.id)).toEqual({ ok: true });
    expect(await repository.delete(save.id)).toEqual({ ok: false, error: "not-found" });
    expect(await repository.getById(save.id)).toEqual({ ok: false, error: "not-found" });
  });
});
