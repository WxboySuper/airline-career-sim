// Tools for curating gameplay airport data in batches that research workers can fill in.
import { readFileSync } from "node:fs";

const MAX_BATCH = 40;
const STATUSES = ["reviewed", "excluded", "deferred", "needs_research"];
const STARTER_SCALES = ["community", "regional"];

/** Airports that get curated first: US airports with an IATA code (scheduled or once-scheduled service). */
export function candidateAirports(raw) {
  const all = Array.isArray(raw) ? raw : Object.values(raw);
  return all.filter((airport) => airport.country === "US" && airport.iata);
}

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Splits candidates into per-state batches of at most `max` airports, ordered by ICAO. */
export function makeBatches(candidates, max = MAX_BATCH) {
  const byState = new Map();
  for (const airport of candidates) {
    byState.set(airport.state, [...(byState.get(airport.state) ?? []), airport]);
  }
  const batches = [];
  for (const [state, airports] of [...byState].sort(([a], [b]) => a.localeCompare(b))) {
    const sorted = [...airports].sort((a, b) => a.icao.localeCompare(b.icao));
    const parts = Math.ceil(sorted.length / max);
    const size = Math.ceil(sorted.length / parts);
    for (let part = 0; part < parts; part += 1) {
      const id = parts === 1 ? slug(state) : `${slug(state)}-${part + 1}`;
      batches.push({ id, state, airports: sorted.slice(part * size, (part + 1) * size) });
    }
  }
  return batches;
}

/**
 * Checks one worker's results against the batch and the game's curated airport rules.
 *
 * @param batch - The batch the worker was given.
 * @param results - The worker's file: curated records keyed by ICAO.
 * @param pipeline - `validateCuratedAirportExport` and `buildAirportPipelineFromValidated` helpers.
 * @returns A list of problems; empty means the batch can be merged.
 */
export function checkBatchResults(batch, results, validateCuratedAirportExport) {
  const problems = [];
  const expected = new Set(batch.airports.map((airport) => airport.icao));
  for (const icao of expected)
    if (!(icao in results)) problems.push(`${icao}: missing from results`);
  for (const icao of Object.keys(results)) {
    if (!expected.has(icao)) problems.push(`${icao}: not part of batch ${batch.id}`);
  }
  const { diagnostics } = validateCuratedAirportExport(results);
  for (const diagnostic of diagnostics) {
    problems.push(`${diagnostic.code ?? "file"}: ${diagnostic.message}`);
  }
  for (const [icao, record] of Object.entries(results)) {
    problems.push(...checkRecord(icao, record));
  }
  return problems;
}

const REQUIRED = [
  "airportScale",
  "airportUseType",
  "hasCommercialService",
  "hasInternationalService",
  "isCargoRelevant",
  "isMilitary",
  "runwayClass",
  "terrainContext",
  "remoteness",
  "marketArea"
];

function checkRecord(icao, record) {
  const problems = [];
  const status = record.curationStatus;
  if (!STATUSES.includes(status)) {
    return [`${icao}: curationStatus must be one of ${STATUSES.join(", ")}`];
  }
  if (record.icao !== icao) problems.push(`${icao}: icao field must match the key`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(record.lastReviewedAt ?? "")) {
    problems.push(`${icao}: lastReviewedAt must be YYYY-MM-DD`);
  }
  const urls = record.researchUrls ?? [];
  if (urls.length === 0 || urls.some((url) => !/^https:\/\//.test(url))) {
    problems.push(`${icao}: researchUrls needs at least one https page that was actually read`);
  }
  if (status === "reviewed") {
    for (const field of REQUIRED) {
      const value = record[field];
      if (value === undefined || value === "" || value === "unknown") {
        problems.push(`${icao}: reviewed airports need ${field}`);
      }
    }
    if (typeof record.startingAirportEligible !== "boolean") {
      problems.push(`${icao}: reviewed airports need startingAirportEligible true or false`);
    }
    if (record.startingAirportEligible && !STARTER_SCALES.includes(record.airportScale)) {
      problems.push(`${icao}: only community or regional airports can be starting airports`);
    }
    if (
      record.startingAirportEligible &&
      (record.isMilitary || record.airportUseType === "private")
    ) {
      problems.push(`${icao}: military or private airports cannot be starting airports`);
    }
  }
  if (status === "excluded" && !record.excludedReason)
    problems.push(`${icao}: excludedReason needed`);
  if (status === "deferred" && !record.deferReason) problems.push(`${icao}: deferReason needed`);
  return problems;
}

/** Combines all checked batch results into one export keyed by ICAO. */
export function mergeResults(resultFiles) {
  const merged = {};
  for (const results of resultFiles) {
    for (const [icao, record] of Object.entries(results)) {
      if (icao in merged) throw new Error(`${icao} appears in more than one batch.`);
      merged[icao] = record;
    }
  }
  return Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
}

/** Reads a JSON file. */
export const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
