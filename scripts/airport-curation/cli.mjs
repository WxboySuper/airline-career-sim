// Usage:
//   node scripts/airport-curation/cli.mjs prepare        write data/curated/batches/<id>.json
//   node scripts/airport-curation/cli.mjs check <id>...  validate data/curated/reviewed/<id>.json
//   node scripts/airport-curation/cli.mjs merge          build data/curated/airports.us.reviewed.json
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";

import { validateCuratedAirportExport } from "../../packages/game-data/src/airportPipeline.ts";
import {
  candidateAirports,
  checkBatchResults,
  makeBatches,
  mergeResults,
  readJson
} from "./lib.mjs";

const BATCHES = "data/curated/batches";
const REVIEWED = "data/curated/reviewed";
const EXPORT = "data/curated/airports.us.reviewed.json";
const [command, ...ids] = process.argv.slice(2);

const write = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);

if (command === "prepare") {
  mkdirSync(BATCHES, { recursive: true });
  const batches = makeBatches(candidateAirports(readJson("data/airports.json")));
  for (const batch of batches) write(`${BATCHES}/${batch.id}.json`, batch);
  console.log(
    `${batches.length} batches, ${batches.reduce((n, b) => n + b.airports.length, 0)} airports`
  );
} else if (command === "check") {
  let failed = false;
  for (const id of ids) {
    const file = `${REVIEWED}/${id}.json`;
    if (!existsSync(file)) {
      console.log(`${id}: no results file at ${file}`);
      failed = true;
      continue;
    }
    const problems = checkBatchResults(
      readJson(`${BATCHES}/${id}.json`),
      readJson(file),
      validateCuratedAirportExport
    );
    console.log(
      problems.length
        ? `${id}: ${problems.length} problems\n  ${problems.join("\n  ")}`
        : `${id}: ok`
    );
    failed ||= problems.length > 0;
  }
  process.exitCode = failed ? 1 : 0;
} else if (command === "merge") {
  const files = readdirSync(REVIEWED).filter((name) => name.endsWith(".json"));
  const bad = files.filter((name) => {
    const id = name.replace(/\.json$/, "");
    return (
      checkBatchResults(
        readJson(`${BATCHES}/${id}.json`),
        readJson(`${REVIEWED}/${name}`),
        validateCuratedAirportExport
      ).length > 0
    );
  });
  if (bad.length) throw new Error(`Fix these batches first: ${bad.join(", ")}`);
  const merged = mergeResults(files.map((name) => readJson(`${REVIEWED}/${name}`)));
  write(EXPORT, merged);
  console.log(`${Object.keys(merged).length} airports from ${files.length} batches -> ${EXPORT}`);
} else {
  throw new Error("Use: prepare | check <id>... | merge");
}
