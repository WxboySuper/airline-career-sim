// Opens review pull requests of 15 to 25 airports for one finished division.
//   node scripts/airport-curation/publish.mjs "<Division>" [--dry-run]
// Reads research results from origin/data/airport-curation and refuses to run until every batch
// of the division is done and passes the checker.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { validateCuratedAirportExport } from "../../packages/game-data/src/airportPipeline.ts";
import {
  DIVISIONS,
  checkBatchResults,
  chunkFiles,
  planPullRequests,
  readJson,
  reviewTable
} from "./lib.mjs";

const [division, flag] = process.argv.slice(2);
const dryRun = flag === "--dry-run";
const SOURCE = "origin/data/airport-curation";
const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 }).trim();

if (!DIVISIONS[division])
  throw new Error(`Division must be one of: ${Object.keys(DIVISIONS).join(", ")}`);
git("fetch", "-q", "origin");

const batches = readdirSync("data/curated/batches")
  .map((name) => readJson(`data/curated/batches/${name}`))
  .filter((batch) => DIVISIONS[division].includes(batch.state));
const results = {};
const missing = [];
for (const batch of batches) {
  let text;
  try {
    text = git("show", `${SOURCE}:data/curated/reviewed/${batch.id}.json`);
  } catch {
    missing.push(batch.id);
    continue;
  }
  const batchResults = JSON.parse(text);
  const problems = checkBatchResults(batch, batchResults, validateCuratedAirportExport);
  if (problems.length > 0)
    throw new Error(`${batch.id} fails the checker:\n${problems.join("\n")}`);
  Object.assign(results, batchResults);
}
if (missing.length > 0) throw new Error(`Not finished yet: ${missing.join(", ")}`);

const airports = batches.flatMap((batch) => batch.airports);
const plans = planPullRequests(airports);
const slug = division.toLowerCase().replace(/[^a-z]+/g, "-");
plans.forEach((plan, index) => {
  const number = `${index + 1} of ${plans.length}`;
  const branch = `data/airports-${slug}-${index + 1}`;
  const first = plan.airports[0].icao;
  const last = plan.airports[plan.airports.length - 1].icao;
  const title = `data(airports): ${division} ${number} (${plan.airports.length} airports, ${plan.states.join(", ")})`;
  const counts = {};
  for (const airport of plan.airports)
    counts[results[airport.icao].curationStatus] =
      (counts[results[airport.icao].curationStatus] ?? 0) + 1;
  const body = `## 🎯 Scope

**Covers:** researched gameplay data for ${plan.airports.length} US airports (${plan.states.join(", ")}), as JSON under \`data/curated/reviewed/\`. Status counts: ${Object.entries(
    counts
  )
    .map(([k, v]) => `${v} ${k}`)
    .join(", ")}.

**Does not cover:** game code, the pipeline, or other airports. Tooling is in #254.

## 👀 For review

Skim the table. Anything marked excluded, deferred or needs research is flagged in the last column. "Start" means the airport can be a starting airport.

${reviewTable(plan, results)}

Sources are listed per airport in \`researchUrls\`. AirNav was down during research, so many records rest on Wikipedia, OurAirports and airport sites; notes say when a fact has a single source. The files pass \`scripts/airport-curation/cli.mjs check\` (every field, a source for every airport, only public community or regional airports as starters).

Researched by claude-haiku-5-5, batched and published by claude-sonnet-5-5.

Authored by: claude-sonnet-5-5 via Claude Code`;
  console.log(`${branch}: ${title}`);
  if (dryRun) return;
  git("checkout", "-q", "-B", branch, "origin/main");
  for (const file of chunkFiles(plan, results)) {
    mkdirSync(dirname(join(file.path)), { recursive: true });
    writeFileSync(file.path, `${JSON.stringify(file.records, null, 2)}\n`);
    git("add", file.path);
  }
  git(
    "commit",
    "-q",
    "-m",
    `data(airports): ${division} ${number} (${first}-${last})`,
    "-m",
    "Researched by Claude Haiku 5.5.\n\nCo-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
  );
  git("push", "-q", "-u", "origin", branch);
  const url = execFileSync(
    "gh",
    ["pr", "create", "--base", "main", "--head", branch, "--title", title, "--body", body],
    { encoding: "utf8" }
  ).trim();
  console.log(url);
});
