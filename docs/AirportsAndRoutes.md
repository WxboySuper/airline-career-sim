# Airports and Routes

The game uses real airport locations and airport codes, but fictional airlines and aircraft.

The raw airport database is stored in `data/airports.json`.

The raw data includes fields such as ICAO, IATA, airport name, city, state, country, elevation, latitude, longitude, and timezone.

The raw airport file should not be treated as fully gameplay-ready. It includes many tiny private fields, airstrips, and airports that may not fit normal airline gameplay without classification or filtering.

The game should use a curated or generated gameplay airport layer built from the raw data.

## Airport Data Pipeline

The app-side airport data pipeline lives in `packages/game-data`.

The pipeline reads raw airport records from `data/airports.json` and curated records from `data/curated/airports.us.reviewed.json`. The reviewed export is committed and regenerated from the researched records by the curation merge command. Each export is an object keyed by airport code. Curated records can include `icao`, `airportScale`, `airportUseType`, `hasCommercialService`, `hasInternationalService`, `isCargoRelevant`, `isMilitary`, `startingAirportEligible`, `runwayClass`, `terrainContext`, `remoteness`, `marketArea`, `notes`, `researchUrls`, `curationStatus`, `lastReviewedAt`, `excludedReason`, and `deferReason`.

The pipeline also accepts `data/curated/airports.json` as a preliminary export when a caller passes that path explicitly.

The app pipeline reads JSON exports and does not depend on the local WIP SQLite curator database.

By default, only records with `curationStatus: "reviewed"` and all required reviewed fields become app-ready. Required fields are `airportScale`, `airportUseType`, `hasCommercialService`, `hasInternationalService`, `isCargoRelevant`, `isMilitary`, `runwayClass`, `terrainContext`, `remoteness`, and `marketArea`. The loader checks the export root and each record, reporting malformed values, curated codes without raw records, skipped statuses, missing required fields, duplicate airport IDs, and missing export files. Options can include non-reviewed statuses for development.

Runway capability helpers are broad gameplay helpers, not exact aircraft certification rules. They should only answer whether an airport broadly supports founder, commuter, regional, or heavy aircraft tiers.

## Airport Design Goals

Airports should:

- Give the player a real geographic world to build within
- Support progression from tiny fields to larger airports
- Shape route opportunities
- Limit certain aircraft or operations by airport class
- Create future constraints through gates, slots, fees, and capacity
- Support hubs and connecting demand
- Allow future expansion into airport partnerships and airport development/growth

## Airport Classes

### Airstrip / Local Field

Tiny airports and private fields.

These may support founder-scale operations, special contracts, or tiny aircraft, but they are not suitable for long-term airline growth without future expansion mechanics.

Typical use:

- Founder operations
- Very small aircraft
- Special contracts
- Remote or rural service

### Community Airport

Small public airports that can support basic commuter service.

Typical use:

- Early scheduled routes
- Small commuter aircraft
- Thin local demand
- Low fees
- Low competition

### Regional Airport

Airports that can support meaningful regional airline operations.

Typical use:

- Scheduled commuter service
- Regional routes
- Early hubs
- Partner feeder operations
- Larger turboprops and regional jets

### Commercial Airport

Airports with stronger passenger demand and more serious airline activity.

Typical use:

- Larger regional operations
- Early mainline-style service
- Stronger competition
- Higher fees
- More route opportunities

### Major Airport

Large airports with strong demand and stronger competition.

Typical use:

- Major route opportunities
- Hub development
- Partner airline activity
- Slot or gate pressure
- Larger aircraft

### Global Gateway

Major international airports.

These are future-focused for long-haul, alliances, global partnerships, premium demand, and heavy competition.

Typical use:

- International service
- Long-haul networks
- Alliances
- Premium passengers
- Heavy slot constraints

## Gameplay Airport Fields

The curated airport layer should add gameplay fields such as:

- Airport class
- Starting airport eligibility
- Local demand rating
- Business demand rating
- Leisure demand rating
- Hub potential
- Gate capacity
- Slot pressure
- Fee level
- Commercial viability
- Runway class
- Partner airline presence
- Competitor presence
- Region
- Market group
- Notes or manual overrides

## Reviewed Airport Data

The game reads its airports from `data/curated/airports.us.reviewed.json`. That file holds the reviewed records only (1603 at the time of writing). Military airports with no commercial service stay in that file, but the game does not use them: they are not destinations or starting choices. The researched files under `data/curated/reviewed/<state>/` are the source. `node scripts/airport-curation/cli.mjs merge` checks every researched record and writes the export. `scripts/generate-reviewed-airports.mjs` then joins the export with coordinates and names from `data/airports.json` and writes `packages/game-data/src/generated/reviewedAirports.ts`. A test fails if the export is out of step with the researched files, or if a record breaks a curated rule.

The export has no coordinates, demand, fees or slot numbers. Those are derived. Nothing is set per airport by hand. The rules are in `packages/game-data/src/reviewedAirportCatalog.ts`.

### Derivation rules

| Field                | Rule                                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Airport class        | Scale maps one to one: airstrip, community, regional, metro becomes `commercial`, major, global gateway.                                    |
| Runway class         | Curated tiny or small becomes `short`, medium becomes `regional`, large becomes `mainline`, heavy stays `heavy`. Runway length is not used. |
| Base score           | Airstrip 10, community 25, regional 45, metro 65, major 80, global gateway 92.                                                              |
| Local demand         | Base, plus remoteness: urban +10, suburban +5, small city 0, rural -5, remote -10, isolated -15.                                            |
| Business demand      | Local demand, plus 5 with airline service, minus 15 without.                                                                                |
| Leisure demand       | Local demand, plus terrain: coastal and island +10, mountain and desert +5, urban -5.                                                       |
| Gates                | Airstrip 0, community 1, regional 3, metro 8, major 15, global gateway 30.                                                                  |
| Hub potential        | Base / 2 with airline service, plus 20 with international service. 0 without airline service.                                               |
| Slot pressure        | Base x 0.6 with airline service. 0 without.                                                                                                 |
| Fees                 | Base x 0.4, plus 10 with airline service.                                                                                                   |
| Commercial viability | Local demand x 0.6, plus 20 with airline service.                                                                                           |
| Partner presence     | Base x 0.5 with airline service. 0 without.                                                                                                 |
| Competitor presence  | Base x 0.4, plus the urban remoteness bonus (urban and suburban). 0 without airline service.                                                |
| Region               | US Census region of the state (Northeast, Midwest, South, West).                                                                            |
| Market group         | The reviewed market area.                                                                                                                   |

Every score is rounded and kept between 0 and 100. Scale sets the largest step between airport sizes. Remoteness and service move the scores within a scale.

### Starting choices and destinations

- **Starting choices** are reviewed airports with `startingAirportEligible` true (881 at the time of writing). A new career starts at the first of them in ICAO order when none is named. Naming any other airport is refused.
- **Destinations** are every reviewed airport except military airports with no commercial service (40 at the time of writing, so 1563 destinations). Joint-use military airports with airline service are destinations. A career holds all of them in memory, so routes and schedules can reference any of them. Stored careers keep only the airport records that differ from the catalog. The rest are rebuilt from the catalog when a career loads (`packages/game-core/src/saveStorage.ts`). A new stored career is about 76 KB (75,721 bytes), against about 1.43 MB for the full save. The save format version does not change: saves that embed their airports still load.
- **Unlocked** airports are the Act 1 classes: airstrip, community and regional. Metro, major and global gateway airports stay known but locked until progression unlocks them.
- KALO and KMCW are reviewed but not starting-eligible. They are destinations. Saves created with them as the home base still load.

## Starting Airports

Starting airports should be limited to airports that fit the founder story.

They should generally be smaller airports where one tiny aircraft makes sense.

A good starting airport should:

- Have enough demand to support early operations
- Not be so large that the player feels like a fake major airline immediately
- Have nearby route opportunities
- Allow growth into commuter operations
- Eventually push the player toward larger regional airports

The player may start at a small airport and eventually outgrow it.

Outgrowing airports is part of progression.

## Airport Progression

The player should not have immediate practical access to every airport type.

Airport access should expand as the airline gains:

- Certification
- Reputation
- Cash stability
- Aircraft capability
- Partner relationships
- Operational trust
- Route authority
- Story progression

This helps the player learn airline growth in layers.

## Future Airport Expansion

Airport expansion is a future branch feature.

Eventually, the player may be able to partner with airports to expand gates, improve facilities, reduce fees, or turn a smaller airport into a larger operation.

This should not be part of the earliest vertical trunk unless explicitly added later.

Possible future airport partnership projects:

- Add gates
- Renovate terminal areas
- Build a maintenance base
- Create a regional concourse
- Commit to minimum service levels
- Receive fee discounts
- Receive route incentives
- Gain exclusive gate rights

## Route Design Goals

Routes should not be simple demand bars.

A route should be a market with passenger behavior, operational constraints, competition, and strategic fit.

Routes should consider:

- Origin airport
- Destination airport
- Distance
- Aircraft suitability
- Passenger demand
- Fare
- Frequency
- Schedule quality
- Airline reputation
- Competition
- Airport class
- Hub connectivity
- Operating cost

## Passenger Demand

Demand should be split into types over time.

Early versions may use simpler demand, but the design should support future expansion.

Passenger demand types may include:

- Local leisure passengers
- Local business passengers
- Connecting leisure passengers
- Connecting business passengers
- Price-sensitive passengers
- Schedule-sensitive passengers
- Reputation-sensitive passengers

## Hubs and Connecting Demand

Hubs should matter.

An airport should not behave the same whether it is a simple destination or a real hub.

A hub creates value by allowing passengers to connect between routes.

Connecting demand should require:

- A viable origin route
- A viable destination route
- A valid connection time
- Reasonable total travel time
- Competitive fare
- Acceptable airline reputation
- Acceptable schedule quality

Hub demand should not be magic. It should come from the network the player built.

## Route Competition

Competition should eventually make routes feel alive.

Competitors may affect:

- Market share
- Fares
- Passenger choice
- Frequency expectations
- Route profitability
- Hub pressure
- Strategic risk

Early versions may use simple competitor presence. Deeper competitor AI can be added later.

## Route Strategic Lessons

Tiny routes teach survival.

Short commuter routes teach frequency and reliability.

Regional routes teach aircraft fit and scheduled operations.

Partner routes teach contract compliance.

Hub routes teach connection timing.

Competitive routes teach market share.

Future national and international routes teach scale, slots, premium demand, and risk.
