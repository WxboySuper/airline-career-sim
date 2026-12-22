// Guards the committed final export against the researched files it was built from.
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { validateCuratedAirportExport } from "../../packages/game-data/src/airportPipeline.ts";
import { buildReviewedExport, listJsonFiles, readJson } from "./lib.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const REVIEWED_DIR = `${root}data/curated/reviewed`;
const EXPORT_FILE = `${root}data/curated/airports.us.reviewed.json`;

const researchedFiles = () =>
  listJsonFiles(REVIEWED_DIR).map((path) => ({ path, records: readJson(path) }));

describe("committed reviewed airport export", () => {
  const { airports, problems } = buildReviewedExport(
    researchedFiles(),
    readJson(`${root}data/airports.json`),
    validateCuratedAirportExport
  );

  it("passes every curated airport rule", () => {
    expect(problems).toEqual([]);
  });

  it("matches the researched files exactly, so it cannot drift out of sync", () => {
    expect(readJson(EXPORT_FILE)).toEqual(airports);
  });

  it("contains only reviewed airports, with no excluded or unfinished records", () => {
    const statuses = new Set(Object.values(airports).map((record) => record.curationStatus));
    expect([...statuses]).toEqual(["reviewed"]);
  });
});
