// Pushes newer research onto open review pull requests and refreshes their tables.
//   node scripts/airport-curation/refresh.mjs
// For every open \`data/airports-*\` pull request, replaces its records with the latest ones from
// origin/data/airport-curation and commits only when something changed.
import { execFileSync } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";

import { buildPr, chunkFiles, readJson } from "./lib.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 }).trim();
const gh = (...args) => execFileSync("gh", args, { encoding: "utf8" }).trim();
git("fetch", "-q", "origin");

const info = {};
const latest = {};
for (const name of readdirSync("data/curated/batches")) {
  const batch = readJson(`data/curated/batches/${name}`);
  for (const airport of batch.airports) info[airport.icao] = airport;
  try {
    Object.assign(
      latest,
      JSON.parse(git("show", `origin/data/airport-curation:data/curated/reviewed/${batch.id}.json`))
    );
  } catch {
    // Batch not finished yet.
  }
}

const prs = JSON.parse(
  gh("pr", "list", "--state", "open", "--limit", "100", "--json", "number,title,headRefName")
);
const wanted = process.argv.slice(2).map(Number);
for (const pr of prs.filter(
  (p) => p.headRefName.startsWith("data/airports-") && wanted.includes(p.number)
)) {
  const files = git(
    "ls-tree",
    "-r",
    "--name-only",
    `origin/${pr.headRefName}`,
    "data/curated/reviewed/"
  )
    .split("\n")
    .filter(Boolean);
  const icaos = files.flatMap((f) =>
    Object.keys(JSON.parse(git("show", `origin/${pr.headRefName}:${f}`)))
  );
  const airports = icaos.map((icao) => info[icao]);
  const plan = { airports, states: [...new Set(airports.map((a) => a.state))] };
  const results = Object.fromEntries(icaos.map((icao) => [icao, latest[icao]]));
  git("checkout", "-q", "-B", pr.headRefName, `origin/${pr.headRefName}`);
  for (const file of chunkFiles(plan, results))
    writeFileSync(file.path, `${JSON.stringify(file.records, null, 2)}\n`);
  if (git("status", "--porcelain") === "") {
    console.log(`#${pr.number}: unchanged`);
    continue;
  }
  git("add", "data/curated/reviewed");
  git(
    "commit",
    "-q",
    "-m",
    "data(airports): refresh records from re-research",
    "-m",
    "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>\nCo-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
  );
  git("push", "-q", "origin", pr.headRefName);
  const { body } = buildPr(plan, results);
  gh("pr", "edit", String(pr.number), "--body", body);
  console.log(`#${pr.number}: refreshed`);
}
