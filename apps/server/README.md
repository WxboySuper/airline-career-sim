# Server database

The server stores each validated save game as a PostgreSQL JSONB snapshot. The owner and save metadata stay in relational columns. Save payload validation uses `saveGameSchema` from `@airline-career-sim/shared` before persistence.

For local development, create a PostgreSQL database named `airline_career_sim`, copy `.env.example` to `.env`, and set `DATABASE_URL` if your local credentials differ. Then run:

```sh
pnpm --filter @airline-career-sim/server db:generate
pnpm --filter @airline-career-sim/server db:migrate:deploy
```

`pnpm --filter @airline-career-sim/server db:migrate:dev --name <migration-name>` creates a new development migration. Client generation and the test suite do not require PostgreSQL to be running.
