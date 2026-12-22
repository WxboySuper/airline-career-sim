import { describe, expect, it } from "vitest";

import {
  aircraftTypes,
  reviewedAirports,
  reviewedSaveAirports,
  startingAirportChoices
} from "@airline-career-sim/game-data";
import {
  type AircraftTypeId,
  type AirportId,
  type UserId,
  saveGameSchema
} from "@airline-career-sim/shared";

import { createNewAirlineSave, validateSaveGameRelationships } from "./index";
import { AIRPORT_LOCKED, checkAirportEligibility } from "./routes/eligibility";

const starterAircraftTypeId = aircraftTypes.find((type) => type.starterAircraft)?.id as
  AircraftTypeId | undefined;

/** Options for a new career. Only the starting airport changes between tests. */
const careerOptions = (starterAirportId?: AirportId) => ({
  userId: "user:starting-airport-test" as UserId,
  airlineName: "Prairie Test Air",
  founderName: "Casey Morgan",
  airlineCode: "PTA",
  starterAircraftTypeId,
  simulationPaceId: "standard" as const,
  difficulty: "standard" as const,
  createdAt: "2026-05-04T08:00:00.000Z",
  currentGameTime: "2026-05-04T08:00:00.000Z",
  ...(starterAirportId ? { starterAirportId } : {})
});

const idFor = (icao: string) => `airport:${icao.toLowerCase()}` as AirportId;

describe("starting airport choices", () => {
  it("starts a new career at a starting-eligible airport when none is named", () => {
    const save = createNewAirlineSave(careerOptions());

    expect(startingAirportChoices.map((airport) => airport.id)).toContain(
      save.airline.homeAirportId
    );
  });

  it("accepts the first and last starting-eligible airports as the base", () => {
    for (const choice of [startingAirportChoices[0], startingAirportChoices.at(-1)]) {
      const save = createNewAirlineSave(careerOptions(choice?.id));

      expect(save.airline.homeAirportId).toBe(choice?.id);
    }
  });

  it("refuses an airport that is reviewed but not marked starting-eligible", () => {
    for (const icao of ["KALO", "KMCW"]) {
      expect(() => createNewAirlineSave(careerOptions(idFor(icao)))).toThrow(
        "Starter airport must be marked starter-airport-eligible."
      );
    }
  });

  it("keeps Act 1 starting choices to community and regional airports with no military use", () => {
    for (const airport of startingAirportChoices) {
      expect(["community", "regional", "airstrip"]).toContain(airport.curated.airportScale);
      expect(airport.curated.isMilitary).toBe(false);
    }
  });
});

describe("destinations in a new career", () => {
  it("embeds every reviewed airport so routes can reach any of them", () => {
    const save = createNewAirlineSave(careerOptions());

    expect(save.airports).toHaveLength(reviewedAirports.length);
    expect(save.knownAirportIds).toHaveLength(reviewedSaveAirports.length);
  });

  it("unlocks the Act 1 airports, so KALO and KMCW are open as destinations", () => {
    const save = createNewAirlineSave(careerOptions(idFor("KCCY")));

    expect(checkAirportEligibility(save, "destination", idFor("KALO"))).toEqual({
      ok: true,
      value: expect.objectContaining({ icao: "KALO" })
    });
    expect(checkAirportEligibility(save, "destination", idFor("KMCW")).ok).toBe(true);
  });

  it("keeps metro and larger airports known but locked until progression unlocks them", () => {
    const save = createNewAirlineSave(careerOptions(idFor("KCCY")));

    expect(save.knownAirportIds).toContain(idFor("KDSM"));
    expect(checkAirportEligibility(save, "destination", idFor("KDSM"))).toEqual({
      ok: false,
      error: expect.objectContaining({ code: AIRPORT_LOCKED })
    });
  });

  it("produces a save that passes the save schema and relationship checks", () => {
    const save = createNewAirlineSave(careerOptions(idFor("KCCY")));

    expect(validateSaveGameRelationships(saveGameSchema.parse(save))).toEqual([]);
  });
});
