import { describe, expect, it } from "vitest";

import {
  candidateAirports,
  checkBatchResults,
  checkRecords,
  chunkFiles,
  makeBatches,
  mergeResults,
  planPullRequests,
  reviewTable
} from "./lib.mjs";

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

describe("planning review pull requests", () => {
  const list = (state, count, prefix) =>
    Array.from({ length: count }, (_, i) => ({
      icao: `${prefix}${String(i).padStart(2, "0")}`,
      state
    }));

  it("keeps every pull request between 15 and 25 airports and never loses an airport", () => {
    const airports = [
      ...list("Texas", 108, "KT"),
      ...list("Utah", 24, "KU"),
      ...list("Ohio", 35, "KO")
    ];
    const plans = planPullRequests(airports);

    for (const plan of plans) {
      expect(plan.airports.length).toBeGreaterThanOrEqual(15);
      expect(plan.airports.length).toBeLessThanOrEqual(25);
    }
    expect(new Set(plans.flatMap((p) => p.airports.map((a) => a.icao))).size).toBe(167);
  });

  it("waits for more airports instead of opening a tiny pull request", () => {
    expect(planPullRequests(list("Vermont", 7, "KV"))).toEqual([]);
    expect(planPullRequests(list("Vermont", 7, "KV"), { flush: true })).toHaveLength(1);
  });

  it("orders airports by division and state, so neighbors review together", () => {
    const plans = planPullRequests([...list("Alabama", 10, "KA"), ...list("Maine", 10, "KM")]);

    expect(plans).toHaveLength(1);
    expect(plans[0].states).toEqual(["Maine", "Alabama"]);
  });

  it("checks finished records on their own", () => {
    expect(checkRecords({ KAAA: reviewed("KAAA") })).toEqual([]);
    expect(checkRecords({ KAAA: reviewed("KAAA", { runwayClass: "unknown" }) })).toHaveLength(1);
  });
});

describe("review output", () => {
  const plan = {
    states: ["Maine"],
    airports: [
      { icao: "KBGR", name: "Bangor Intl", city: "Bangor", state: "Maine" },
      { icao: "KAUG", name: "Augusta State", city: "Augusta", state: "Maine" }
    ]
  };
  const results = {
    KBGR: reviewed("KBGR", { notes: "a|b" }),
    KAUG: { icao: "KAUG", curationStatus: "excluded", excludedReason: "Closed" }
  };

  it("files airports by state with the ICAO range in the name", () => {
    const [file] = chunkFiles(plan, results);
    expect(file.path).toBe("data/curated/reviewed/maine/KAUG-KBGR.json");
    expect(Object.keys(file.records)).toEqual(["KAUG", "KBGR"]);
  });

  it("gives reviewers one row per airport and flags the ones needing a look", () => {
    const table = reviewTable(plan, results);
    expect(table.split("\n")).toHaveLength(4);
    expect(table).toContain("Excluded: Closed");
    expect(table).toContain("a/b");
  });
});
