import { readFile } from "node:fs/promises";

import { rawAirportEntrySchema } from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import {
  mapStarterDestinationAirportId,
  mapStarterHomeAirportId,
  mapStarterLockedAirports,
  mapStarterRawAirports,
  mapStarterRoute
} from "./mapStarterData";
import { curatedAirportStubs, rawAirportSourceStub, starterAirports } from "./index";

interface RawAirportFileEntry {
  icao: string;
  iata?: string;
  name: string;
  city: string;
  state?: string;
  country: string;
  elevation?: number;
  lat?: number;
  lon?: number;
  tz?: string;
}

describe("map starter data", () => {
  it("validates generated starter airport records against the raw airport schema", () => {
    for (const airport of Object.values(mapStarterRawAirports)) {
      expect(() => rawAirportEntrySchema.parse(airport)).not.toThrow();
    }
    expect(mapStarterRawAirports.KORD.iata).toBe("ORD");
    expect(mapStarterRawAirports.KMKE.iata).toBe("MKE");
  });

  it("keeps generated coordinates and names identical to data/airports.json", async () => {
    const source = JSON.parse(
      await readFile(new URL("../../../data/airports.json", import.meta.url), "utf8")
    ) as Record<string, RawAirportFileEntry>;

    for (const [code, airport] of Object.entries(mapStarterRawAirports)) {
      const raw = source[code];
      expect(raw).toBeDefined();
      if (!raw) continue;
      expect(airport.icao).toBe(raw.icao);
      expect(airport.iata).toBe(raw.iata);
      expect(airport.name).toBe(raw.name);
      expect(airport.city).toBe(raw.city);
      expect(airport.state).toBe(raw.state);
      expect(airport.country).toBe(raw.country);
      expect(airport.elevationFeet).toBe(Math.round(Number(raw.elevation)));
      expect(airport.latitude).toBe(raw.lat);
      expect(airport.longitude).toBe(raw.lon);
      expect(airport.timezone).toBe(raw.tz);
    }
  });

  it("exposes every airport from the existing curated starter data as locked", () => {
    expect(mapStarterLockedAirports).toBe(curatedAirportStubs);
    expect(mapStarterLockedAirports).toHaveLength(starterAirports.length);
    expect(mapStarterLockedAirports.map((airport) => airport.icao)).toEqual(
      Object.values(rawAirportSourceStub).map((airport) => airport.icao)
    );
    for (const airport of mapStarterLockedAirports) {
      const starter = starterAirports.find((candidate) => candidate.id === airport.id);
      expect(starter).toBeDefined();
      expect(starter?.curated.airportScale).toBe(airport.airportClass);
    }
  });

  it("links the starter route from home ORD to Milwaukee MKE", () => {
    expect(mapStarterHomeAirportId).toBe("airport:kord");
    expect(mapStarterDestinationAirportId).toBe("airport:kmke");
    expect(mapStarterRoute).toEqual({
      id: "route:kord-kmke",
      originAirportId: "airport:kord",
      destinationAirportId: "airport:kmke"
    });
  });
});
