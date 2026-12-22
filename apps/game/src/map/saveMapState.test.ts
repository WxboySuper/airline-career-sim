import { describe, expect, it } from "vitest";

import { aircraftTypes, startingAirportChoices } from "@airline-career-sim/game-data";
import { createNewAirlineSave } from "@airline-career-sim/game-core";
import type { AircraftTypeId, AirportId, SaveGame, UserId } from "@airline-career-sim/shared";

import { mapStateFromSave, toMapAirportFromSave } from "./saveMapState";

const createSave = (): SaveGame =>
  createNewAirlineSave({
    userId: "user:map-state-test" as UserId,
    airlineName: "North Air",
    founderName: "Casey Morgan",
    airlineCode: "NTH",
    starterAirportId: "airport:kccy" as AirportId,
    starterAircraftTypeId: aircraftTypes.find((type) => type.starterAircraft)?.id as AircraftTypeId,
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
          id: "route:kccy-kmcw" as never,
          airlineId: save.airline.id,
          originAirportId: "airport:kccy" as AirportId,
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

    expect(mapState.homeAirportId).toBe("airport:kccy");
    expect(mapState.airports).toHaveLength(save.airports.length);
    expect(mapState.airports.find((airport) => airport.id === "airport:kccy")).toMatchObject({
      icao: "KCCY",
      iata: "CCY",
      airportClass: "community",
      city: "Charles City",
      unlocked: true
    });
    expect(mapState.airports.find((airport) => airport.id === "airport:kmcw")?.unlocked).toBe(true);
    expect(mapState.airports.find((airport) => airport.id === "airport:kdsm")).toMatchObject({
      airportClass: "commercial",
      unlocked: false
    });
    expect(mapState.routes).toEqual([
      {
        id: "route:kccy-kmcw",
        originAirportId: "airport:kccy",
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
    expect(startingAirportChoices.length).toBeGreaterThan(0);
  });
});
