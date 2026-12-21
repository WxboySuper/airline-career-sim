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
import { curatedAirportStubs, rawAirportSourceStub } from "./index";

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
  it("validates starter airport records against the raw airport schema", () => {
    for (const airport of Object.values(mapStarterRawAirports)) {
      expect(() => rawAirportEntrySchema.parse(airport)).not.toThrow();
    }
    for (const airport of mapStarterLockedAirports) {
      expect(() => rawAirportEntrySchema.parse(airport)).not.toThrow();
    }
    expect(mapStarterRawAirports.KORD.iata).toBe("ORD");
    expect(mapStarterRawAirports.KMKE.iata).toBe("MKE");
  });

  it("keeps coordinates and names identical to data/airports.json", async () => {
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
      expect(airport.elevationFeet).toBe(raw.elevation);
      expect(airport.latitude).toBe(raw.lat);
      expect(airport.longitude).toBe(raw.lon);
      expect(airport.timezone).toBe(raw.tz);
    }
  });

  it("mirrors the existing starter airport stubs as locked airports", () => {
    expect(mapStarterLockedAirports.map((airport) => airport.icao)).toEqual(
      Object.values(rawAirportSourceStub).map((airport) => airport.icao)
    );
    for (const locked of mapStarterLockedAirports) {
      const raw = rawAirportSourceStub[locked.icao as keyof typeof rawAirportSourceStub];
      const curated = curatedAirportStubs.find((airport) => airport.icao === locked.icao);
      expect(raw).toEqual({
        icao: locked.icao,
        iata: locked.iata,
        name: locked.name,
        city: locked.city,
        state: locked.state,
        country: locked.country,
        elevationFeet: locked.elevationFeet,
        latitude: locked.latitude,
        longitude: locked.longitude,
        timezone: locked.timezone
      });
      expect(curated?.airportClass).toBe(locked.airportClass);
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
