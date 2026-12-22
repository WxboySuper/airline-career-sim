import { describe, expect, it } from "vitest";

import { candidateAirports, checkBatchResults, makeBatches, mergeResults } from "./lib.mjs";

const airport = (icao, state, iata = "XXX") => ({ icao, iata, state, country: "US" });
const noDiagnostics = () => ({ diagnostics: [] });
const reviewed = (icao, extra = {}) => ({
  icao,
  curationStatus: "reviewed",
  lastReviewedAt: "2026-12-21",
  researchUrls: ["https://www.airnav.com/airport/" + icao],
  airportScale: "community",
  airportUseType: "public",
  hasCommercialService: false,
  hasInternationalService: false,
  isCargoRelevant: false,
  isMilitary: false,
  runwayClass: "small",
  terrainContext: "flat",
  remoteness: "rural",
  marketArea: "Example",
  startingAirportEligible: true,
  ...extra
});

describe("airport curation batches", () => {
  it("only picks US airports that have an IATA code", () => {
    const raw = [
      airport("KAAA", "Ohio"),
      airport("KBBB", "Ohio", ""),
      { ...airport("CYYZ", "Ontario"), country: "CA" }
    ];
    expect(candidateAirports(raw).map((a) => a.icao)).toEqual(["KAAA"]);
  });

  it("splits big states evenly and keeps every airport in exactly one batch", () => {
    const many = Array.from({ length: 90 }, (_, i) =>
      airport(`K${String(i).padStart(3, "0")}`, "Texas")
    );
    const batches = makeBatches([...many, airport("KZZZ", "Utah")], 40);

    expect(batches.map((b) => [b.id, b.airports.length])).toEqual([
      ["texas-1", 30],
      ["texas-2", 30],
      ["texas-3", 30],
      ["utah", 1]
    ]);
    expect(batches.flatMap((b) => b.airports).length).toBe(91);
  });
});

describe("checking a worker's results", () => {
  const batch = { id: "ohio", airports: [airport("KAAA", "Ohio")] };
  const check = (results) => checkBatchResults(batch, results, noDiagnostics);

  it("accepts a fully researched airport", () => {
    expect(check({ KAAA: reviewed("KAAA") })).toEqual([]);
  });

  it("rejects missing, extra and unsourced airports", () => {
    expect(check({})).toContain("KAAA: missing from results");
    expect(check({ KAAA: reviewed("KAAA"), KOTH: reviewed("KOTH") })).toContain(
      "KOTH: not part of batch ohio"
    );
    expect(check({ KAAA: reviewed("KAAA", { researchUrls: [] }) })[0]).toMatch(/researchUrls/);
  });

  it("will not let a reviewed airport skip a required field", () => {
    expect(check({ KAAA: reviewed("KAAA", { runwayClass: "unknown" }) })).toEqual([
      "KAAA: reviewed airports need runwayClass"
    ]);
  });

  it("keeps big, military and private airports out of the starting list", () => {
    expect(check({ KAAA: reviewed("KAAA", { airportScale: "major" }) })[0]).toMatch(
      /starting airports/
    );
    expect(check({ KAAA: reviewed("KAAA", { isMilitary: true }) })[0]).toMatch(
      /military or private/
    );
  });

  it("makes excluded and deferred airports say why", () => {
    const base = {
      icao: "KAAA",
      lastReviewedAt: "2026-12-21",
      researchUrls: ["https://example.com"]
    };
    expect(check({ KAAA: { ...base, curationStatus: "excluded" } })).toEqual([
      "KAAA: excludedReason needed"
    ]);
    expect(check({ KAAA: { ...base, curationStatus: "deferred" } })).toEqual([
      "KAAA: deferReason needed"
    ]);
    expect(
      check({ KAAA: { ...base, curationStatus: "excluded", excludedReason: "Closed" } })
    ).toEqual([]);
  });

  it("merges batches sorted by code and refuses duplicates", () => {
    expect(Object.keys(mergeResults([{ KBBB: {} }, { KAAA: {} }]))).toEqual(["KAAA", "KBBB"]);
    expect(() => mergeResults([{ KAAA: {} }, { KAAA: {} }])).toThrow(/more than one batch/);
  });
});
