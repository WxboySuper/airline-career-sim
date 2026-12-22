import { describe, expect, it } from "vitest";
import { aircraftTypes, sampleRoutes, startingAirportChoices } from "@airline-career-sim/game-data";
import { airportIdSchema } from "@airline-career-sim/shared";
import type { AirportId, AirportClass, CuratedAirport, SaveGame } from "@airline-career-sim/shared";
import { createNewAirlineSave } from "../index.js";
import { canOpenRoute } from "./authority.js";
import {
  AIRPORT_CLASS_NOT_ALLOWED,
  AIRPORT_LOCKED,
  AIRPORT_MISSING,
  checkAirportEligibility,
  checkRouteEligibility,
  checkRouteAirportEligibility
} from "./eligibility.js";

const HOME_AIRPORT_ID = "airport:kccy" as AirportId;
const OTHER_AIRPORT_ID = "airport:kmcw" as AirportId;

/**
 * Builds a fresh founder save with the starter inputs the other game-core tests use.
 *
 * @returns A new Act 1 save.
 */
const freshSave = (): SaveGame =>
  createNewAirlineSave({
    userId: "user:local-founder",
    airlineName: "Cedar Valley Air",
    airlineCode: "CVA",
    founderName: "Local Founder",
    starterAirportId: startingAirportChoices[0]?.id,
    starterAircraftTypeId: aircraftTypes.find((item) => item.starterAircraft)?.id,
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: "2026-05-04T08:00:00.000-05:00",
    currentGameTime: "2026-05-04T08:00:00.000-05:00"
  });

/**
 * Builds an airport record that is a copy of the community fixture with a different class.
 *
 * @param id - Airport id to give the record.
 * @param airportClass - Curated class the record should carry.
 * @returns A curated airport record that parses against the shared schema shape.
 */
const airportOfClass = (id: string, airportClass: AirportClass): CuratedAirport => {
  const [template] = startingAirportChoices;
  if (!template) {
    throw new Error("Fixture requires at least one starter airport.");
  }
  return { ...template, id: airportIdSchema.parse(id), airportClass };
};

/**
 * Adds an airport record to the save and optionally marks it unlocked.
 *
 * @param save - Save to extend.
 * @param airport - Airport record to add.
 * @param unlocked - Whether the airline should hold the airport.
 * @returns A copy of the save with the airport present and unlocked as requested.
 */
const withAirport = (save: SaveGame, airport: CuratedAirport, unlocked: boolean): SaveGame => ({
  ...save,
  airports: [...save.airports.filter((item) => item.id !== airport.id), airport],
  unlockedAirportIds: unlocked
    ? [...save.unlockedAirportIds.filter((id) => id !== airport.id), airport.id]
    : save.unlockedAirportIds.filter((id) => id !== airport.id)
});

/**
 * Removes an airport from the airline's unlocked list without touching its record.
 *
 * @param save - Save to change.
 * @param airportId - Airport to lock again.
 * @returns A copy of the save with the airport locked.
 */
const lockAirport = (save: SaveGame, airportId: AirportId): SaveGame => ({
  ...save,
  unlockedAirportIds: save.unlockedAirportIds.filter((id) => id !== airportId)
});

describe("airport eligibility for route candidates", () => {
  it("accepts a community airport the airline has unlocked", () => {
    const save = freshSave();

    const result = checkAirportEligibility(save, "origin", HOME_AIRPORT_ID);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe(HOME_AIRPORT_ID);
      expect(result.value.airportClass).toBe("community");
    }
  });

  it("refuses an airport that exists in the save but is still locked, naming the role and airport", () => {
    const save = withAirport(
      freshSave(),
      airportOfClass("airport:locked-community", "community"),
      false
    );

    const result = checkAirportEligibility(
      save,
      "destination",
      airportIdSchema.parse("airport:locked-community")
    );

    expect(result).toEqual({
      ok: false,
      error: {
        code: AIRPORT_LOCKED,
        role: "destination",
        airportId: "airport:locked-community"
      }
    });
  });

  it("refuses an airport id with no record in the save as missing, not locked", () => {
    const save = freshSave();
    const ghostId = airportIdSchema.parse("airport:ghost");
    const withGhostUnlocked: SaveGame = {
      ...save,
      unlockedAirportIds: [...save.unlockedAirportIds, ghostId]
    };

    const result = checkAirportEligibility(withGhostUnlocked, "origin", ghostId);

    expect(result).toEqual({
      ok: false,
      error: { code: AIRPORT_MISSING, role: "origin", airportId: "airport:ghost" }
    });
  });

  it.each(["airstrip", "community"] as const)(
    "lets the airline serve %s airports once unlocked, since founder operations start there",
    (airportClass) => {
      const airport = airportOfClass(`airport:test-${airportClass}`, airportClass);
      const save = withAirport(freshSave(), airport, true);

      const result = checkAirportEligibility(save, "origin", airport.id);

      expect(result.ok).toBe(true);
    }
  );

  it("lets the airline serve a regional airport that is explicitly unlocked, as Act 1 limited regional access", () => {
    const airport = airportOfClass("airport:test-regional", "regional");
    const save = withAirport(freshSave(), airport, true);

    const result = checkAirportEligibility(save, "destination", airport.id);

    expect(result.ok).toBe(true);
  });

  it("refuses a regional airport that is not unlocked with airport-locked, not a class error", () => {
    const airport = airportOfClass("airport:locked-regional", "regional");
    const save = withAirport(freshSave(), airport, false);

    const result = checkAirportEligibility(save, "origin", airport.id);

    expect(result).toEqual({
      ok: false,
      error: { code: AIRPORT_LOCKED, role: "origin", airportId: airport.id }
    });
  });

  it.each(["commercial", "major", "global-gateway"] as const)(
    "refuses a %s airport in Act 1 even when the airline has unlocked it",
    (airportClass) => {
      const airport = airportOfClass(`airport:test-${airportClass}`, airportClass);
      const save = withAirport(freshSave(), airport, true);

      const result = checkAirportEligibility(save, "destination", airport.id);

      expect(result).toEqual({
        ok: false,
        error: {
          code: AIRPORT_CLASS_NOT_ALLOWED,
          role: "destination",
          airportId: airport.id,
          airportClass
        }
      });
    }
  );

  it("checks the lock before the class, so a locked large airport reports locked", () => {
    const airport = airportOfClass("airport:locked-major", "major");
    const save = withAirport(freshSave(), airport, false);

    const result = checkAirportEligibility(save, "origin", airport.id);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe(AIRPORT_LOCKED);
    }
  });
});

describe("route airport pair eligibility", () => {
  it("returns both airport records when origin and destination are both open", () => {
    const save = withAirport(freshSave(), airportOfClass("airport:kccy-twin", "community"), true);

    const result = checkRouteAirportEligibility(
      save,
      HOME_AIRPORT_ID,
      airportIdSchema.parse("airport:kccy-twin")
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.origin.id).toBe(HOME_AIRPORT_ID);
      expect(result.value.destination.id).toBe("airport:kccy-twin");
    }
  });

  it("reports the origin first when both airports fail", () => {
    const save = withAirport(freshSave(), airportOfClass("airport:big", "major"), true);
    const badOrigin = airportIdSchema.parse("airport:big");
    const badDestination = airportIdSchema.parse("airport:ghost");

    const result = checkRouteAirportEligibility(save, badOrigin, badDestination);

    expect(result).toEqual({
      ok: false,
      error: {
        code: AIRPORT_CLASS_NOT_ALLOWED,
        role: "origin",
        airportId: "airport:big",
        airportClass: "major"
      }
    });
  });

  it("reports a locked destination when the origin is open", () => {
    const save = lockAirport(freshSave(), OTHER_AIRPORT_ID);

    const result = checkRouteAirportEligibility(save, HOME_AIRPORT_ID, OTHER_AIRPORT_ID);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual({
        code: AIRPORT_LOCKED,
        role: "destination",
        airportId: OTHER_AIRPORT_ID
      });
    }
  });
});

describe("full route eligibility", () => {
  it("opens a scheduled route between two unlocked community airports and returns authority status", () => {
    const save = withAirport(freshSave(), airportOfClass("airport:kccy-twin", "community"), true);

    const result = checkRouteEligibility(save, {
      routeType: "scheduled",
      originAirportId: HOME_AIRPORT_ID,
      destinationAirportId: airportIdSchema.parse("airport:kccy-twin")
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.authority.scheduledRouteLimit).toBe(1);
      expect(result.value.destination.airportClass).toBe("community");
    }
  });

  it("refuses a route to a locked airport even when route authority allows the kind", () => {
    const save = lockAirport(freshSave(), OTHER_AIRPORT_ID);

    const result = checkRouteEligibility(save, {
      routeType: "scheduled",
      originAirportId: HOME_AIRPORT_ID,
      destinationAirportId: OTHER_AIRPORT_ID
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toEqual({
        code: AIRPORT_LOCKED,
        role: "destination",
        airportId: OTHER_AIRPORT_ID
      });
    }
  });

  it("returns the authority refusal before any airport check when the kind is not granted", () => {
    const save = lockAirport(freshSave(), OTHER_AIRPORT_ID);

    const result = checkRouteEligibility(save, {
      routeType: "partner",
      originAirportId: HOME_AIRPORT_ID,
      destinationAirportId: OTHER_AIRPORT_ID
    });

    expect(result).toEqual({
      ok: false,
      error: { code: "authority-insufficient", routeType: "partner" }
    });
  });

  it("returns route-limit-reached before an airport check when every scheduled slot is in use", () => {
    const [template] = sampleRoutes;
    if (!template) {
      throw new Error("Fixture requires at least one sample route.");
    }
    const save: SaveGame = {
      ...freshSave(),
      routes: [{ ...template, routeType: "scheduled" }]
    };
    const lockedDestination = lockAirport(save, OTHER_AIRPORT_ID);

    const result = checkRouteEligibility(lockedDestination, {
      routeType: "scheduled",
      originAirportId: HOME_AIRPORT_ID,
      destinationAirportId: OTHER_AIRPORT_ID
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("route-limit-reached");
    }
  });

  it("does not change canOpenRoute: the authority result matches it for the same candidate kind", () => {
    const save = freshSave();

    const direct = canOpenRoute(save, { routeType: "scheduled" });
    const composed = checkRouteEligibility(save, {
      routeType: "scheduled",
      originAirportId: HOME_AIRPORT_ID,
      destinationAirportId: HOME_AIRPORT_ID
    });

    expect(direct.ok).toBe(true);
    if (direct.ok && composed.ok) {
      expect(composed.value.authority).toEqual(direct.value);
    }
  });

  it("never mutates the save it checks", () => {
    const save = withAirport(freshSave(), airportOfClass("airport:big", "major"), true);
    const snapshot = structuredClone(save);

    checkRouteEligibility(save, {
      routeType: "scheduled",
      originAirportId: HOME_AIRPORT_ID,
      destinationAirportId: airportIdSchema.parse("airport:big")
    });

    expect(save).toEqual(snapshot);
  });
});
