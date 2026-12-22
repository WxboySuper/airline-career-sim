import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { curatedAirportSchema } from "@airline-career-sim/shared";
import type { RawAirportEntry } from "@airline-career-sim/shared";

import {
  buildAirportPipelineFromValidated,
  type CuratedAirportExportRecord
} from "./airportPipeline";
import { generatedReviewedCuratedAirports } from "./generated/reviewedAirports";
import {
  deriveGameplayFields,
  regionForState,
  reviewedAirports,
  reviewedSaveAirports,
  startingAirportChoices
} from "./reviewedAirportCatalog";

const rawAirport: RawAirportEntry = {
  icao: "KTST",
  name: "Test Field",
  city: "Testville",
  state: "Iowa",
  country: "US",
  latitude: 42.5,
  longitude: -93.2,
  timezone: "America/Chicago"
};

/** A reviewed curated record with the given fields changed. */
const reviewed = (
  overrides: Partial<CuratedAirportExportRecord> = {}
): CuratedAirportExportRecord => ({
  icao: "KTST",
  curationStatus: "reviewed",
  lastReviewedAt: "2026-12-21",
  researchUrls: ["https://en.wikipedia.org/wiki/Test_Field"],
  airportScale: "regional",
  airportUseType: "public",
  hasCommercialService: true,
  hasInternationalService: false,
  isCargoRelevant: false,
  isMilitary: false,
  runwayClass: "medium",
  terrainContext: "flat",
  remoteness: "small_city",
  marketArea: "Testville, Iowa",
  startingAirportEligible: false,
  ...overrides
});

/** Derives the gameplay fields for a test record through the real pipeline. */
const derive = (overrides: Partial<CuratedAirportExportRecord> = {}) => {
  const [airport] = buildAirportPipelineFromValidated(
    { KTST: rawAirport },
    { KTST: reviewed(overrides) }
  ).airports;
  if (!airport) throw new Error("Test airport did not pass the pipeline.");
  return deriveGameplayFields(airport.curated, airport.state);
};

const SCORE_FIELDS = [
  "localDemandRating",
  "businessDemandRating",
  "leisureDemandRating",
  "hubPotential",
  "slotPressure",
  "feeLevel",
  "commercialViability",
  "partnerPresence",
  "competitorPresence"
] as const;

const committedExport = JSON.parse(
  readFileSync(new URL("../../../data/curated/airports.us.reviewed.json", import.meta.url), "utf8")
) as Record<string, CuratedAirportExportRecord>;

describe("deriving gameplay fields from reviewed facts", () => {
  it("gives bigger airports more gates, fees and demand, all else equal", () => {
    const community = derive({ airportScale: "community", hasCommercialService: true });
    const regional = derive({ airportScale: "regional", hasCommercialService: true });

    expect(regional.gateCapacity).toBeGreaterThan(community.gateCapacity);
    expect(regional.feeLevel).toBeGreaterThan(community.feeLevel);
    expect(regional.localDemandRating).toBeGreaterThan(community.localDemandRating);
  });

  it("gives isolated airports less local demand than urban airports of the same scale", () => {
    const urban = derive({ remoteness: "urban" });
    const isolated = derive({ remoteness: "isolated" });

    expect(isolated.localDemandRating).toBeLessThan(urban.localDemandRating);
  });

  it("gives coastal airports more leisure demand than flat ones", () => {
    const coastal = derive({ terrainContext: "coastal" });
    const flat = derive({ terrainContext: "flat" });

    expect(coastal.leisureDemandRating).toBeGreaterThan(flat.leisureDemandRating);
  });

  it("gives airports with international service more hub potential", () => {
    const domestic = derive({ hasInternationalService: false });
    const international = derive({ hasInternationalService: true });

    expect(international.hubPotential).toBeGreaterThan(domestic.hubPotential);
  });

  it("gives airports without airline service no hub, slot, partner or competitor pressure", () => {
    const quiet = derive({ hasCommercialService: false });

    expect(quiet.hubPotential).toBe(0);
    expect(quiet.slotPressure).toBe(0);
    expect(quiet.partnerPresence).toBe(0);
    expect(quiet.competitorPresence).toBe(0);
  });

  it("refuses to derive fields for a reviewed airport that is missing a required field", () => {
    const [airport] = buildAirportPipelineFromValidated(
      { KTST: rawAirport },
      { KTST: reviewed() }
    ).airports;
    if (!airport) throw new Error("Test airport did not pass the pipeline.");

    expect(() =>
      deriveGameplayFields({ ...airport.curated, remoteness: undefined }, airport.state)
    ).toThrow("Reviewed airport is missing remoteness.");
  });

  it("keeps every derived score between 0 and 100", () => {
    for (const airport of reviewedAirports) {
      const fields = deriveGameplayFields(airport.curated, airport.state);
      for (const field of SCORE_FIELDS) {
        expect(fields[field], `${airport.icao} ${field}`).toBeGreaterThanOrEqual(0);
        expect(fields[field], `${airport.icao} ${field}`).toBeLessThanOrEqual(100);
      }
    }
  });
});

describe("military airports without airline service", () => {
  const records = Object.values(committedExport);
  const militaryOnly = records.filter(
    (record) => record.isMilitary === true && record.hasCommercialService !== true
  );
  const joint = records.filter(
    (record) => record.isMilitary === true && record.hasCommercialService === true
  );

  it("has military-only airports in the committed export to test against", () => {
    expect(militaryOnly.length).toBeGreaterThan(0);
  });

  it("keeps military-only airports out of the game catalog and save records", () => {
    const icaos = new Set(
      [...reviewedAirports, ...reviewedSaveAirports].map((airport) => airport.icao)
    );

    for (const record of militaryOnly) {
      expect(icaos.has(record.icao ?? ""), record.icao).toBe(false);
    }
  });

  it("keeps joint-use airports that have airline service in the catalog", () => {
    const icaos = new Set(reviewedSaveAirports.map((airport) => airport.icao));

    expect(joint.length).toBeGreaterThan(0);
    for (const record of joint) {
      expect(icaos.has(record.icao ?? ""), record.icao).toBe(true);
    }
  });

  it("never offers a military-only airport as a starting choice", () => {
    const icaos = new Set(militaryOnly.map((record) => record.icao));

    expect(startingAirportChoices.some((airport) => icaos.has(airport.icao))).toBe(false);
  });
});

describe("reviewed airport catalog", () => {
  it("keeps every reviewed airport the game uses in the catalog", () => {
    const expected = Object.values(committedExport).filter(
      (record) => !(record.isMilitary === true && record.hasCommercialService !== true)
    );

    expect(reviewedAirports).toHaveLength(expected.length);
    expect(reviewedSaveAirports).toHaveLength(reviewedAirports.length);
  });

  it("keeps the generated module in step with the committed export", () => {
    expect(generatedReviewedCuratedAirports).toEqual(committedExport);
  });

  it("offers starting choices only for records marked starting-eligible", () => {
    const expected = Object.values(committedExport).filter(
      (record) => record.startingAirportEligible === true
    );

    expect(startingAirportChoices).toHaveLength(expected.length);
    for (const airport of startingAirportChoices) {
      expect(airport.flags.startingAirportEligible).toBe(true);
      expect(airport.curated.isMilitary).toBe(false);
      expect(["airstrip", "community", "regional"]).toContain(airport.curated.airportScale);
    }
  });

  it("keeps KALO and KMCW as destinations, not as starting choices", () => {
    const ids = startingAirportChoices.map((airport) => airport.icao);
    const destinations = reviewedSaveAirports.map((airport) => airport.icao);

    expect(ids).not.toContain("KALO");
    expect(ids).not.toContain("KMCW");
    expect(destinations).toEqual(expect.arrayContaining(["KALO", "KMCW"]));
  });

  it("writes a save record for every airport that matches the curated airport schema", () => {
    for (const airport of reviewedSaveAirports) {
      const result = curatedAirportSchema.safeParse(airport);
      expect(result.success, airport.icao).toBe(true);
    }
  });

  it("assigns every reviewed airport to a region", () => {
    const regions = new Set(reviewedSaveAirports.map((airport) => airport.region));

    expect(regions.has("Unassigned")).toBe(false);
  });

  it("leaves an airport with no state in the Unassigned region", () => {
    expect(regionForState(undefined)).toBe("Unassigned");
  });

  it("maps states to the US Census regions", () => {
    expect(regionForState("Iowa")).toBe("Midwest");
    expect(regionForState("Texas")).toBe("South");
    expect(regionForState("New York")).toBe("Northeast");
    expect(regionForState("Alaska")).toBe("West");
    expect(regionForState("Narnia")).toBe("Unassigned");
  });
});
