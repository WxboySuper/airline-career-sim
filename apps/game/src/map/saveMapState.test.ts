import { describe, expect, it } from "vitest";

import { aircraftTypes, starterAirports } from "@airline-career-sim/game-data";
import { createNewAirlineSave } from "@airline-career-sim/game-core";
import type { AircraftTypeId, AirportId, SaveGame, UserId } from "@airline-career-sim/shared";

import { mapStateFromSave, toMapAirportFromSave } from "./saveMapState";

const createSave = (): SaveGame =>
  createNewAirlineSave({
    userId: "user:map-state-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kalo" as AirportId,
    starterAircraftTypeId: aircraftTypes.find((type) => type.starterAircraft)
      ?.id as AircraftTypeId,
    simulationPaceId: "standard",
    difficulty: "standard",
    createdAt: "2026-05-04T08:00:00.000Z",
    currentGameTime: "2026-05-04T08:00:00.000Z"
  });

describe("save-derived map state", () => {
  it("builds map airports, unlock status, routes, and home airport from the save", () => {
    const save = createSave();
    const withRoute: SaveGame = {
      ...save,
      routes: [
        {
          id: "route:kalo-kmcw" as never,
          airlineId: save.airline.id,
          originAirportId: "airport:kalo" as AirportId,
          destinationAirportId: "airport:kmcw" as AirportId,
          distanceNm: 84,
          status: "active",
          routeType: "scheduled",
          fare: 95,
          demandSummary: {
            localDemand: 0,
            businessDemand: 0,
            leisureDemand: 0,
            connectingDemand: 0
          },
          marketPlaceholder: {
            localPassengerInterest: 38,
            demandConfidence: 35,
            marketSource: "test"
          },
          frequencySummary: { weeklyRoundTrips: 0, targetDailyFrequency: 0 },
          assignedScheduleIds: [],
          performanceHistory: [],
          relatedContractIds: [],
          unlockRequirements: [],
          createdAt: save.currentGameTime
        }
      ]
    };

    const mapState = mapStateFromSave(withRoute);

    expect(mapState.homeAirportId).toBe("airport:kalo");
    expect(mapState.airports.map((airport) => airport.id)).toEqual([
      "airport:kalo",
      "airport:kmcw"
    ]);
    expect(mapState.airports.every((airport) => airport.unlocked)).toBe(true);
    expect(mapState.airports[0]).toMatchObject({
      icao: "KALO",
      iata: "ALO",
      airportClass: "community",
      city: "Waterloo"
    });
    expect(mapState.routes).toEqual([
      {
        id: "route:kalo-kmcw",
        originAirportId: "airport:kalo",
        destinationAirportId: "airport:kmcw"
      }
    ]);
  });

  it("derives locked status from unlockedAirportIds and omits empty IATA text", () => {
    const save = createSave();
    const airport = save.airports[0];
    if (!airport) throw new Error("Expected starter airport.");
    const lockedSave: SaveGame = { ...save, unlockedAirportIds: [] };

    const mapped = toMapAirportFromSave(lockedSave, {
      ...airport,
      iata: "",
      state: undefined
    });

    expect(mapped.unlocked).toBe(false);
    expect(mapped.iata).toBeUndefined();
    expect(mapped.state).toBeUndefined();
    expect(starterAirports.length).toBeGreaterThan(0);
  });
});
