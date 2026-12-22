import { airportIdSchema, routeIdSchema } from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import { resolveMapSelection } from "./selection";
import type { MapAirport, MapRoute } from "./types";

const airport: MapAirport = {
  id: airportIdSchema.parse("airport:kord"),
  icao: "KORD",
  iata: "ORD",
  name: "Chicago O'Hare International Airport",
  city: "Chicago",
  state: "Illinois",
  country: "US",
  latitude: 41.97859955,
  longitude: -87.90480042,
  unlocked: true
};

const route: MapRoute = {
  id: routeIdSchema.parse("route:kord-kmke"),
  originAirportId: airport.id,
  destinationAirportId: airportIdSchema.parse("airport:kmke")
};

describe("resolveMapSelection", () => {
  it("resolves clicked airport and route features to typed selections", () => {
    expect(
      resolveMapSelection({ entityKind: "airport", id: "airport:kord" }, [airport], [route])
    ).toEqual({ kind: "airport", airportId: airport.id });
    expect(
      resolveMapSelection({ entityKind: "route", id: "route:kord-kmke" }, [airport], [route])
    ).toEqual({ kind: "route", routeId: route.id });
  });

  it("ignores missing, stale, or malformed feature properties", () => {
    expect(resolveMapSelection(null, [airport], [route])).toBeNull();
    expect(resolveMapSelection(undefined, [airport], [route])).toBeNull();
    expect(resolveMapSelection({ entityKind: "airport" }, [airport], [route])).toBeNull();
    expect(resolveMapSelection({ entityKind: "airport", id: 42 }, [airport], [route])).toBeNull();
    expect(
      resolveMapSelection({ entityKind: "airport", id: "airport:gone" }, [airport], [route])
    ).toBeNull();
    expect(
      resolveMapSelection({ entityKind: "route", id: "route:gone" }, [airport], [route])
    ).toBeNull();
    expect(
      resolveMapSelection({ entityKind: "other", id: "airport:kord" }, [airport], [route])
    ).toBeNull();
  });
});
