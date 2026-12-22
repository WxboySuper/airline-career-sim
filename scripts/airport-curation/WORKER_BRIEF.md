# Airport research brief

You are researching real US airports for an airline career simulation game. You are given ONE batch id (for example `texas-2`). Edit no file other than your one results file.

## Input

`data/curated/batches/<batch>.json` lists the airports (ICAO, IATA, name, city, state, location). Research EVERY airport on the web with your web fetch and search tools. Use AirNav (https://www.airnav.com/airport/<ICAO>, with runways, use, services and nearby town), the FAA, the airport's own site, and Wikipedia only as a secondary source. If AirNav is down (503), use airport-data.com or the airport's site. Open the pages; never guess from the name. Public data only. Work one airport at a time and keep going until all are done. Save the results file every 5 airports.

## Output

Create `data/curated/reviewed/<batch>.json`: a JSON object keyed by ICAO code, one record per airport in the batch, none missing, none extra. Copy the shape of the finished examples in `data/curated/reviewed/delaware.json`. Fields:

- `icao` (same as key), `curationStatus`, `lastReviewedAt` ("YYYY-MM-DD", today), `researchUrls` (https pages you actually read, at least one)
- `airportScale`: "airstrip" (tiny or private-style field, no scheduled service) | "community" (small public airport, general aviation or very thin commuter service) | "regional" (regular regional airline service) | "metro" (medium hub or large metro airport) | "major" (large hub) | "global_gateway" (major international gateway)
- `airportUseType`: "private" | "public" | "municipal" | "military" | "cargo" | "heliport" | "seaplane" | "mixed" | "unknown"
- `hasCommercialService` (true only if scheduled passenger airline service exists today), `hasInternationalService`, `isCargoRelevant` (meaningful scheduled cargo operations), `isMilitary` (true also for joint-use military fields): booleans
- `runwayClass` by the longest usable paved runway: "tiny" (under 3,000 ft or unpaved) | "small" (3,000 to 4,999) | "medium" (5,000 to 7,499) | "large" (7,500 to 10,999) | "heavy" (11,000 or more)
- `terrainContext`: "flat" | "coastal" | "mountain" | "desert" | "island" | "remote" | "urban" | "mixed"
- `remoteness`: "urban" | "suburban" | "small_city" | "rural" | "remote" | "isolated"
- `marketArea`: short name of the metro or town market it serves
- `startingAirportEligible` (boolean): true only for a public, non-military airport of scale "community" or "regional" with a paved runway of at least 3,000 ft, in or near a real town with some demand, where one tiny aircraft could plausibly start an air service. Everything else false.
- `notes`: one or two plain sentences of facts that justify the values.

`curationStatus`:

- "reviewed" when every field is verified.
- "excluded" (+ `excludedReason`) for closed, heliport-only, seaplane-only, private-use-only, duplicate or military bases. An air force base is isMilitary true, airportUseType "military", excluded, reason: civilian use only by prior permission. AirNav's "public use" label does not override this.
- "deferred" (+ `deferReason`) to wait for a later phase.
- "needs_research" when sources conflict and you cannot choose.

Excluded and deferred records still need icao, curationStatus, lastReviewedAt, researchUrls and the reason. Never invent a URL or a fact. Decide conflicts yourself: the FAA first, then the airport's own site, then AirNav, and note the conflict. For large commercial airports, scheduled cargo (FedEx, UPS, freight airlines) counts as isCargoRelevant true.

## Check

Run `pnpm install` once if needed, then `pnpm exec tsx scripts/airport-curation/cli.mjs check <batch>` and fix every problem until it prints "<batch>: ok". If tsx cannot find the game packages, run `pnpm --filter @airline-career-sim/shared build` first.

## Finish

Commit only your results file with a Conventional Commit message (`feat(data): research <batch> airports`), a blank line, then your own Co-Authored-By line. Then `git pull --rebase origin data/airport-curation` and `git push origin HEAD:data/airport-curation`. Open no pull request, merge nothing, change no other file. Report in two lines: counts of reviewed, excluded, deferred, needs_research, and anything you were unsure about.
