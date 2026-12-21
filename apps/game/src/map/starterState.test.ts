import {
  mapStarterHomeAirportId,
  mapStarterLockedAirports,
  mapStarterRawAirports
} from "@airline-career-sim/game-data/map-starter";
import { airportIdSchema } from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import { buildStarterMapState, starterMapState, toMapAirportFromRaw } from "./starterState";

describe("starter map state", () => {
  it("derives home ORD and route ORD-MKE from packaged airport data", () => {
    const state = buildStarterMapState();
    const home = state.airports.find((airport) => airport.id === state.homeAirportId);
    const destination = state.airports.find(
      (airport) => airport.id === state.routes[0]?.destinationAirportId
    );

    expect(state.homeAirportId).toBe(mapStarterHomeAirportId);
    expect(home).toMatchObject({
      id: "airport:kord",
      icao: "KORD",
      iata: "ORD",
      name: mapStarterRawAirports.KORD.name,
      latitude: mapStarterRawAirports.KORD.latitude,
      longitude: mapStarterRawAirports.KORD.longitude,
      unlocked: true
    });
    expect(home?.airportClass).toBeUndefined();
    expect(destination).toMatchObject({
      id: "airport:kmke",
      icao: "KMKE",
      iata: "MKE",
      name: mapStarterRawAirports.KMKE.name,
      latitude: mapStarterRawAirports.KMKE.latitude,
      longitude: mapStarterRawAirports.KMKE.longitude,
      unlocked: true
    });
    expect(state.routes).toEqual([
      {
        id: "route:kord-kmke",
        originAirportId: "airport:kord",
        destinationAirportId: "airport:kmke"
      }
    ]);
  });

  it("includes existing curated starter airports as locked known airports", () => {
    const state = buildStarterMapState();
    const locked = state.airports.filter((airport) => !airport.unlocked);

    expect(locked).toHaveLength(mapStarterLockedAirports.length);
    expect(locked.every((airport) => airport.airportClass === "community")).toBe(true);
    expect(locked.map((airport) => airport.icao)).toEqual(
      mapStarterLockedAirports.map((airport) => airport.icao)
    );
    expect(starterMapState).toEqual(state);
  });

  it("converts raw airport records and optional IATA text", () => {
    const raw = toMapAirportFromRaw(
      {
        ...mapStarterRawAirports.KORD,
        iata: ""
      },
      { unlocked: false, airportClass: "major" }
    );
    expect(raw.id).toBe("airport:kord");
    expect(raw.iata).toBeUndefined();
    expect(raw.airportClass).toBe("major");
    expect(raw.unlocked).toBe(false);

    const withoutIata = toMapAirportFromRaw(
      {
        icao: "KAAA",
        name: "Sample Field",
        city: "Sample City",
        country: "US",
        latitude: 40,
        longitude: -90,
        timezone: "America/Chicago"
      },
      { unlocked: true }
    );
    expect(withoutIata.id).toBe(airportIdSchema.parse("airport:kaaa"));
    expect(withoutIata.iata).toBeUndefined();
    expect(withoutIata.state).toBeUndefined();
  });
});
