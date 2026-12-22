// Tools for curating gameplay airport data in batches that research workers can fill in.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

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

/** Groups of states a researcher reviews together (US Census divisions; Alaska and Hawaii stand apart). */
export const DIVISIONS = {
  "New England": [
    "Connecticut",
    "Maine",
    "Massachusetts",
    "New Hampshire",
    "Rhode Island",
    "Vermont"
  ],
  "Mid-Atlantic": ["New Jersey", "New York", "Pennsylvania"],
  "South Atlantic": [
    "Delaware",
    "Maryland",
    "Virginia",
    "West Virginia",
    "North Carolina",
    "South Carolina",
    "Georgia",
    "Florida"
  ],
  "East South Central": ["Kentucky", "Tennessee", "Alabama", "Mississippi"],
  "West South Central": ["Arkansas", "Louisiana", "Oklahoma", "Texas"],
  "East North Central": ["Illinois", "Indiana", "Michigan", "Ohio", "Wisconsin"],
  "West North Central": [
    "Iowa",
    "Kansas",
    "Minnesota",
    "Missouri",
    "Nebraska",
    "North Dakota",
    "South Dakota"
  ],
  Mountain: ["Arizona", "Colorado", "Idaho", "Montana", "Nevada", "New Mexico", "Utah", "Wyoming"],
  Pacific: ["California", "Oregon", "Washington", "Hawaii"],
  Alaska: ["Alaska"]
};

const STATE_ORDER = Object.values(DIVISIONS).flat();

/**
 * Cuts finished airports into pull requests of 15 to 25 airports, in division and state order.
 * Fewer than `min` airports wait for more, unless `flush` is set.
 *
 * @param airports - Finished airports as `{ icao, state }`.
 * @param options - `min` and `max` pull request size, and `flush` to emit a smaller last one.
 * @returns Pull requests as lists of airports, each with the states it covers.
 */
export function planPullRequests(airports, { min = 15, max = 25, flush = false } = {}) {
  const sorted = [...airports].sort(
    (a, b) =>
      STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) || a.icao.localeCompare(b.icao)
  );
  if (sorted.length === 0 || (sorted.length < min && !flush)) return [];
  const parts = Math.ceil(sorted.length / max);
  const size = Math.ceil(sorted.length / parts);
  return Array.from({ length: parts }, (_, part) => {
    const list = sorted.slice(part * size, (part + 1) * size);
    return { airports: list, states: [...new Set(list.map((airport) => airport.state))] };
  });
}

/** Checks finished records without needing the batch they came from. */
export function checkRecords(results) {
  return Object.entries(results).flatMap(([icao, record]) => checkRecord(icao, record));
}

/** Lays one pull request's airports out as files: one JSON file per state, named by its ICAO range. */
export function chunkFiles(plan, results) {
  return plan.states.map((state) => {
    const icaos = plan.airports
      .filter((airport) => airport.state === state)
      .map((airport) => airport.icao)
      .sort();
    const slug = state.toLowerCase().replace(/[^a-z]+/g, "-");
    return {
      path: `data/curated/reviewed/${slug}/${icaos[0]}-${icaos[icaos.length - 1]}.json`,
      records: Object.fromEntries(icaos.map((icao) => [icao, results[icao]]))
    };
  });
}

/** A short line that tells a reviewer why a record needs a second look, or nothing. */
export function reviewFlag(record) {
  if (record.curationStatus === "excluded") return `Excluded: ${record.excludedReason}`;
  if (record.curationStatus === "deferred") return `Deferred: ${record.deferReason}`;
  if (record.curationStatus === "needs_research") return "Needs research";
  return "";
}

/** Markdown table a reviewer can scan instead of opening the files. */
export function reviewTable(plan, results) {
  const rows = plan.airports.map((airport) => {
    const record = results[airport.icao];
    const service = record.hasCommercialService ? "yes" : "no";
    const note = reviewFlag(record) || (record.notes ?? "").slice(0, 90);
    return `| ${airport.icao} | ${airport.name} (${airport.city}, ${airport.state}) | ${record.curationStatus} | ${record.airportScale ?? "-"} | ${record.runwayClass ?? "-"} | ${service} | ${record.startingAirportEligible ? "start" : ""} | ${note.replace(/\|/g, "/")} |`;
  });
  return [
    "| Code | Airport | Status | Scale | Runway | Airline service | Start | Note |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...rows
  ].join("\n");
}

/** Title and description for one review pull request. */
export function buildPr(plan, results) {
  const counts = {};
  for (const airport of plan.airports) {
    const status = results[airport.icao].curationStatus;
    counts[status] = (counts[status] ?? 0) + 1;
  }
  const summary = Object.entries(counts)
    .map(([k, v]) => `${v} ${k}`)
    .join(", ");
  return {
    title: `data(airports): ${plan.airports.length} airports, ${plan.states.join(", ")}`,
    body: `## 🎯 Scope

**Covers:** researched gameplay data for ${plan.airports.length} US airports (${plan.states.join(", ")}), as JSON under \`data/curated/reviewed/\`. ${summary}.

**Does not cover:** game code, the pipeline, or other airports. The tooling is in #254.

## 👀 For review

Skim the table. Excluded, deferred and needs-research airports are flagged in the last column. "Start" means the airport can be a starting airport.

${reviewTable(plan, results)}

Every airport lists its sources in \`researchUrls\`. AirNav was down during research, so many records rest on Wikipedia, OurAirports, FAA data and airport sites; notes say when a fact has one source. The files pass the batch checker (all fields, a source for every airport, only public community or regional airports as starters).

Researched by claude-haiku-5-5, batched and published by claude-sonnet-5-5.

Authored by: claude-sonnet-5-5 via Claude Code`
  };
}

/**
 * Lists every JSON file under a folder, including the per-state folders of reviewed results.
 *
 * @param dir - Folder to search.
 * @returns Paths to the JSON files, sorted so the merge is stable.
 */
export function listJsonFiles(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return listJsonFiles(path);
      return entry.name.endsWith(".json") ? [path] : [];
    })
    .sort();
}

/**
 * Builds the final reviewed airport export from every researched results file.
 *
 * Every record must pass the game's curated airport rules. Every ICAO must exist in the raw airport
 * file. Only `reviewed` records make it into the export; excluded, deferred and unfinished records are
 * checked but left out.
 *
 * @param resultFiles - Results files as `{ path, records }`, where records are keyed by ICAO.
 * @param rawAirports - Raw airport records from `data/airports.json`, keyed by ICAO.
 * @param validateCuratedAirportExport - The game's curated airport validator.
 * @returns `{ airports, problems }`. Airports are the reviewed records sorted by ICAO. Problems
 *   is empty when the export can be written.
 */
export function buildReviewedExport(resultFiles, rawAirports, validateCuratedAirportExport) {
  const problems = [];
  let merged = {};
  try {
    merged = mergeResults(resultFiles.map((file) => file.records));
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }
  problems.push(...checkRecords(merged));
  const { airports, diagnostics } = validateCuratedAirportExport(merged);
  for (const diagnostic of diagnostics) {
    problems.push(`${diagnostic.code ?? "file"}: ${diagnostic.message}`);
  }
  for (const icao of Object.keys(merged)) {
    if (!rawAirports[icao]) problems.push(`${icao}: not in the raw airport file`);
  }
  const reviewed = Object.fromEntries(
    Object.entries(airports).filter(([, record]) => record.curationStatus === "reviewed")
  );
  return { airports: reviewed, problems };
}
