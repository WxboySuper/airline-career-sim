import { startingAirportChoices } from "@airline-career-sim/game-data";
import type { AirportId } from "@airline-career-sim/shared";
import { describe, expect, it } from "vitest";

import {
  STARTER_AIRPORT_PAGE_SIZE,
  type StarterAirportOption,
  searchStarterAirports
} from "./starterAirportSearch";

const airport = (
  icao: string,
  city: string,
  name: string,
  state: string,
  iata?: string
): StarterAirportOption => ({
  id: `airport:${icao.toLowerCase()}` as AirportId,
  icao,
  iata,
  city,
  name,
  state
});

const fixture = [
  airport("KAAA", "Ames", "Ames Municipal Airport", "Iowa", "AMW"),
  airport("KBBB", "Waterloo", "Waterloo Regional Airport", "Iowa", "ALO"),
  airport("KCCC", "Mason City", "Mason City Municipal Airport", "Iowa", "MCW"),
  airport("KDDD", "Waterloo", "Waterloo Municipal Airport", "Wisconsin"),
  airport("KEEE", "Charles City", "Charles City Regional", "Iowa", "CCY")
];

const codes = (result: { shown: StarterAirportOption[] }) => result.shown.map((item) => item.icao);

describe("searching starting airports", () => {
  it("finds an airport by ICAO, IATA, city, airport name, or state", () => {
    expect(codes(searchStarterAirports(fixture, "KBBB"))).toEqual(["KBBB"]);
    expect(codes(searchStarterAirports(fixture, "mcw"))).toEqual(["KCCC"]);
    expect(codes(searchStarterAirports(fixture, "charles city"))).toEqual(["KEEE"]);
    expect(codes(searchStarterAirports(fixture, "municipal"))).toEqual(["KAAA", "KCCC", "KDDD"]);
    expect(codes(searchStarterAirports(fixture, "wisconsin"))).toEqual(["KDDD"]);
  });

  it("ignores case and extra spaces", () => {
    expect(codes(searchStarterAirports(fixture, "  MASON   city "))).toEqual(["KCCC"]);
  });

  it("requires every word to match, so a city and state narrow the list", () => {
    expect(codes(searchStarterAirports(fixture, "waterloo"))).toEqual(["KBBB", "KDDD"]);
    expect(codes(searchStarterAirports(fixture, "waterloo iowa"))).toEqual(["KBBB"]);
  });

  it("ranks exact code matches above names and cities", () => {
    expect(codes(searchStarterAirports(fixture, "ames"))).toEqual(["KAAA"]);
    const ranked = searchStarterAirports(
      [airport("KWWW", "Nowhere", "Other", "Iowa", "ALO"), ...fixture],
      "alo"
    );
    expect(codes(ranked)[0]).toBe("KWWW");
  });

  it("returns the first page in list order when the query is empty", () => {
    const result = searchStarterAirports(fixture, "   ");

    expect(codes(result)).toEqual(["KAAA", "KBBB", "KCCC", "KDDD", "KEEE"]);
    expect(result.total).toBe(fixture.length);
  });

  it("shows at most one page and reports the full match count", () => {
    const many = Array.from({ length: 120 }, (_, index) =>
      airport(`KX${String(index).padStart(3, "0")}`, "Town", "Field", "Iowa")
    );
    const result = searchStarterAirports(many, "town", { limit: STARTER_AIRPORT_PAGE_SIZE });

    expect(result.shown).toHaveLength(STARTER_AIRPORT_PAGE_SIZE);
    expect(result.total).toBe(120);
  });

  it("keeps the selected airport on screen even when it falls past the page", () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      airport(`KX${String(index).padStart(3, "0")}`, "Town", "Field", "Iowa")
    );
    const selected = many[25]?.id;
    const result = searchStarterAirports(many, "town", { limit: 5, selectedId: selected });

    expect(result.shown).toHaveLength(5);
    expect(result.shown[0]?.id).toBe(selected);
  });

  it("finds no airports for a query that matches nothing", () => {
    expect(searchStarterAirports(fixture, "zzzz")).toEqual({
      shown: [],
      total: 0,
      limit: STARTER_AIRPORT_PAGE_SIZE
    });
  });

  it("finds real starting airports from the reviewed catalog without listing them all", () => {
    const result = searchStarterAirports(startingAirportChoices, "");

    expect(result.total).toBe(startingAirportChoices.length);
    expect(result.total).toBeGreaterThan(STARTER_AIRPORT_PAGE_SIZE);
    expect(result.shown).toHaveLength(STARTER_AIRPORT_PAGE_SIZE);
    expect(codes(searchStarterAirports(startingAirportChoices, "ccy"))).toContain("KCCY");
    expect(searchStarterAirports(startingAirportChoices, "iowa").total).toBe(37);
  });
});
