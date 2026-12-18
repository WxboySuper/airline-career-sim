# Architecture

The project is a single public monorepo.

The game is designed around a large-screen core client, local-first saves, and a future mobile companion.

The first playable client is a Tauri desktop app. It works offline and stores JSON saves in the app data directory. A web build on Cloudflare Workers comes after the core career trunk.

The marketing website is separate from the game client. It is used for the landing page, project information, screenshots, roadmap, devlogs, and other public-facing pages.

The mobile companion is a future secondary client for monitoring, reports, simple actions, and catch-up. It is not the primary story gameplay client.

## Repository Layout

- `apps/marketing`: public website and landing pages
- `apps/game`: large-screen game client
- `apps/server`: backend API
- `packages/game-core`: pure simulation engine
- `packages/game-data`: aircraft, airports, contracts, objectives, and story data
- `packages/shared`: shared types, schemas, and API contracts

## Core Rule

Simulation logic lives in `packages/game-core`.

The game client, backend, desktop wrapper, and future mobile companion should not duplicate simulation rules.

Manual simulation and operations catch-up should use the same core simulation logic.

## Frontend

Both the marketing site and game client use React with Vite.

The marketing site and game client are separate apps because they have different goals.

The marketing site should be lightweight, public-facing, and content-focused.

The game client should be large-screen focused and optimized for simulator gameplay.

## Backend

The hosted web backend uses Cloudflare Workers with Hono. It is planned after the core career trunk.

The backend is responsible for:

- Verifying Firebase ID tokens with `jose` for hosted web saves
- Storing and loading owner-scoped saves in Cloudflare D1
- Serving data needed by the hosted web client

The backend should stay focused. It should not contain duplicated simulation rules or run catch-up.

## Authentication

Firebase Auth is used for hosted web identity and save ownership.

The Cloudflare Worker verifies Firebase ID tokens with `jose`. Local desktop and browser saves do not require authentication.

## Database

Cloudflare D1 is the planned database for the hosted web build.

The project is moving away from VPS hosting. V1 desktop and browser builds use local saves.

The project should avoid database choices that make migration difficult.

The hosted web build will store save JSON in D1 after the core career trunk.

The database design should avoid unnecessary storage growth and support future migration.

## ORM

The hosted web Worker will use typed SQL for D1.

Typed SQL keeps the initial D1 schema and queries direct:

- D1-compatible SQL migrations
- Parameterized queries
- A small schema with few tables

The Worker and D1 work comes after the core career trunk.

## Save Strategy

V1 stores saves locally on each client. The desktop app writes JSON files in Tauri's app data directory. The browser build uses IndexedDB.

The save repository interface lives behind a backend-neutral port in shared packages. Client code receives a platform-specific repository implementation.

The hosted web build will use D1 for save JSON and ownership metadata after the core career trunk.

Cloud save sync is a future branch listed in `docs/DevelopmentRoadmap.md` and is not part of V1.

Possible saved data includes:

- User
- Airline metadata
- Current save state
- Aircraft
- Routes
- Schedules
- Contracts
- Career objectives
- Simulation reports
- Last simulated time

## Operations Catch-Up

Operations catch-up runs in `packages/game-core` on each client.

Catch-up should be triggered when the player opens the game or explicitly requests catch-up.

Each client should:

1. Load the airline save.
2. Calculate eligible catch-up time.
3. Run catch-up through the shared simulation engine.
4. Stop if blocking events occur.
5. Save the updated game state through its repository.
6. Show a catch-up report.

Catch-up should not trigger major story decisions automatically.

## Platform Direction

Version 1.0 focuses on the Tauri desktop app, with local JSON saves in the app data directory.

V1 also supports browser-local saves in IndexedDB. The hosted web build on Cloudflare Workers comes after the core career trunk.

Other platform options:

- Hosted web version using Cloudflare Workers, Hono, and D1
- Mobile companion through PWA or mobile app

The architecture should avoid assumptions that make these future options difficult.

## Mobile Companion Direction

The future mobile companion should not be a full replacement for the large-screen game client.

The companion may support:

- Airline status monitoring
- Cash and finance summaries
- Fleet status
- Route status
- Recent reports
- Catch-up reports
- Simple operations controls
- Pausing operations

The companion should not initially support:

- Major story decisions
- Complex route planning
- Complex schedule editing
- Partner breakaway decisions
- Full campaign progression

## Development Priorities

The first technical priority is a stable shared simulation core.

The second priority is local saves for the desktop and browser clients.

The third priority is the large-screen game client.

The marketing site can be built early but should not distract from the core game.

## Cost Awareness

The project should remain as close to no-cost as possible during early development.

Preferred deployment approach:

- Tauri desktop app as the preferred development and test target
- Browser-local IndexedDB saves for V1 web builds
- Cloudflare Workers with Hono and D1 for hosted web after the core career trunk
- Firebase Auth token verification with `jose` for hosted web saves

The project should avoid paid dependencies unless they are clearly necessary.
