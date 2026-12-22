// Opens review pull requests of 15 to 25 airports from whatever research has finished.
//   node scripts/airport-curation/publish.mjs [--dry-run] [--flush]
// Reads results from origin/data/airport-curation. Batches that fail the checker are skipped and
// reported. Airports already published are remembered in ~/.airline-career-sim/published-airports.json.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { validateCuratedAirportExport } from "../../packages/game-data/src/airportPipeline.ts";
import { checkBatchResults, chunkFiles, planPullRequests, readJson, reviewTable } from "./lib.mjs";

const flags = process.argv.slice(2);
const dryRun = flags.includes("--dry-run");
const flush = flags.includes("--flush");
const SOURCE = "origin/data/airport-curation";
const LEDGER = join(homedir(), ".airline-career-sim", "published-airports.json");
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 }).trim();

git("fetch", "-q", "origin");
const published = new Set(existsSync(LEDGER) ? readJson(LEDGER) : []);
const results = {};
const airports = [];
const skipped = [];
for (const name of readdirSync("data/curated/batches")) {
  const batch = readJson(`data/curated/batches/${name}`);
  let batchResults;
  try {
    batchResults = JSON.parse(git("show", `${SOURCE}:data/curated/reviewed/${batch.id}.json`));
  } catch {
    continue;
  }
  const problems = checkBatchResults(batch, batchResults, validateCuratedAirportExport);
  if (problems.length > 0) {
    skipped.push(`${batch.id} (${problems.length} problems)`);
    continue;
  }
  Object.assign(results, batchResults);
  airports.push(...batch.airports.filter((airport) => !published.has(airport.icao)));
}
if (skipped.length > 0) console.log(`Skipped, fails the checker: ${skipped.join(", ")}`);

const plans = planPullRequests(airports, { flush });
console.log(`${airports.length} finished airports waiting, ${plans.length} pull requests to open`);

for (const plan of plans) {
  const first = plan.airports[0].icao;
  const last = plan.airports[plan.airports.length - 1].icao;
  const branch = `data/airports-${first}-${last}`.toLowerCase();
  const title = `data(airports): ${plan.airports.length} airports, ${plan.states.join(", ")}`;
  const counts = {};
  for (const airport of plan.airports) {
    const status = results[airport.icao].curationStatus;
    counts[status] = (counts[status] ?? 0) + 1;
  }
  const body = `## 🎯 Scope

**Covers:** researched gameplay data for ${plan.airports.length} US airports (${plan.states.join(", ")}), as JSON under \`data/curated/reviewed/\`. ${Object.entries(
    counts
  )
    .map(([k, v]) => `${v} ${k}`)
    .join(", ")}.

**Does not cover:** game code, the pipeline, or other airports. The tooling is in #254.

## 👀 For review

Skim the table. Excluded, deferred and needs-research airports are flagged in the last column. "Start" means the airport can be a starting airport.

${reviewTable(plan, results)}

Every airport lists its sources in \`researchUrls\`. AirNav was down during research, so many records rest on Wikipedia, OurAirports, FAA data and airport sites; notes say when a fact has one source. The files pass the batch checker (all fields, a source for every airport, only public community or regional airports as starters).

Researched by claude-haiku-5-5, batched and published by claude-sonnet-5-5.

Authored by: claude-sonnet-5-5 via Claude Code`;
  console.log(`${branch}: ${title}`);
  if (dryRun) continue;
  git("checkout", "-q", "-B", branch, "origin/main");
  for (const file of chunkFiles(plan, results)) {
    mkdirSync(dirname(file.path), { recursive: true });
    writeFileSync(file.path, `${JSON.stringify(file.records, null, 2)}\n`);
    git("add", file.path);
  }
  git(
    "commit",
    "-q",
    "-m",
    `data(airports): ${plan.airports.length} airports (${first} to ${last})`,
    "-m",
    "Researched by Claude Haiku 5.5.\n\nCo-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
  );
  git("push", "-q", "-u", "origin", branch);
  console.log(
    execFileSync(
      "gh",
      ["pr", "create", "--base", "main", "--head", branch, "--title", title, "--body", body],
      { encoding: "utf8" }
    ).trim()
  );
  for (const airport of plan.airports) published.add(airport.icao);
  mkdirSync(dirname(LEDGER), { recursive: true });
  writeFileSync(LEDGER, JSON.stringify([...published].sort()));
}
