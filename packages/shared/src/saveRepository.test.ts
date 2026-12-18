import { describe, expect, it } from "vitest";

import { sampleSaveGame } from "../../game-data/src/index";
import { createInMemorySaveRepository } from "./saveRepository";

describe("in-memory save repository", () => {
  it("rejects duplicate IDs without replacing the original save", async () => {
    const repository = createInMemorySaveRepository();
    const first = structuredClone(sampleSaveGame);
    const duplicate = structuredClone(sampleSaveGame);
    duplicate.airline.name = "Other Airline";

    expect((await repository.create(first)).ok).toBe(true);
    expect(await repository.create(duplicate)).toEqual({ ok: false, error: "duplicate-id" });
    const loaded = await repository.getById(first.id);
    expect(loaded.ok && loaded.value.airline.name).toBe(first.airline.name);
  });

  it("returns not-found results for missing loads, replacements, and deletes", async () => {
    const repository = createInMemorySaveRepository();

    expect(await repository.getById(sampleSaveGame.id)).toEqual({ ok: false, error: "not-found" });
    expect(await repository.replace(sampleSaveGame)).toEqual({ ok: false, error: "not-found" });
    expect(await repository.delete(sampleSaveGame.id)).toEqual({ ok: false, error: "not-found" });
  });

  it("returns detached payloads from create and load", async () => {
    const repository = createInMemorySaveRepository();
    const created = await repository.create(sampleSaveGame);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    created.value.airline.name = "Mutated create result";

    const loaded = await repository.getById(sampleSaveGame.id);
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    loaded.value.airline.name = "Mutated load result";

    const secondLoad = await repository.getById(sampleSaveGame.id);
    expect(secondLoad.ok && secondLoad.value.airline.name).toBe(sampleSaveGame.airline.name);
  });

  it("lists metadata only", async () => {
    const repository = createInMemorySaveRepository();
    await repository.create(sampleSaveGame);

    const [metadata] = await repository.list();
    expect(metadata).toEqual({
      id: sampleSaveGame.id,
      name: sampleSaveGame.airline.name,
      formatVersion: 1,
      createdAt: sampleSaveGame.simulationConfig.createdAt,
      updatedAt: sampleSaveGame.simulationConfig.createdAt,
      revision: 1
    });
    expect(metadata).not.toHaveProperty("data");
    expect(metadata).not.toHaveProperty("airline");
  });

  it("increments revisions and rejects stale replacements", async () => {
    const repository = createInMemorySaveRepository();
    await repository.create(sampleSaveGame);
    const replacement = structuredClone(sampleSaveGame);
    replacement.airline.name = "Revised Airline";

    expect(await repository.replace(replacement, 2)).toEqual({
      ok: false,
      error: "revision-conflict"
    });
    expect((await repository.list())[0]?.revision).toBe(1);
    expect((await repository.replace(replacement, 1)).ok).toBe(true);
    expect((await repository.list())[0]?.revision).toBe(2);
  });
});
