import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { saveGameSchema } from "@airline-career-sim/shared";

import { validateSaveGameRelationships } from "./index";

/**
 * A save created before the reviewed airport data replaced the KALO and KMCW stubs.
 * Its home is KALO and it carries its own copy of both airports.
 */
const legacyKaloSave = JSON.parse(
  readFileSync(new URL("./fixtures/legacy-kalo-save.json", import.meta.url), "utf8")
) as unknown;

describe("saves created with the old KALO and KMCW stubs", () => {
  it("still parses and passes relationship checks", () => {
    const parsed = saveGameSchema.parse(legacyKaloSave);

    expect(validateSaveGameRelationships(parsed)).toEqual([]);
  });

  it("keeps its home airport and the airports it embeds", () => {
    const save = saveGameSchema.parse(legacyKaloSave);

    expect(save.airline.homeAirportId).toBe("airport:kalo");
    expect(save.airports.map((airport) => airport.icao).sort()).toEqual(["KALO", "KMCW"]);
    expect(save.unlockedAirportIds).toContain("airport:kalo");
  });
});
