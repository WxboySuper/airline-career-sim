# Server database

The server stores each validated save game as a PostgreSQL JSONB snapshot. The owner and save metadata stay in relational columns. Save payload validation uses `saveGameSchema` from `@airline-career-sim/shared` before persistence.

The database uses Prisma 8 and needs PostgreSQL 15 or later.

| Path                                        | What it is                                           |
| ------------------------------------------- | ---------------------------------------------------- |
| `src/prisma/contract.prisma`                | The schema you edit                                  |
| `src/prisma/contract.json`, `contract.d.ts` | Generated from the schema and committed; do not edit |
| `migrations/`                               | Migration history                                    |

For local development, create a PostgreSQL database named `airline_career_sim`, copy `.env.example` to `.env`, and set `DATABASE_URL` if your local credentials differ. Then run:

```sh
pnpm --filter @airline-career-sim/server db:generate
pnpm --filter @airline-career-sim/server db:migrate:deploy
```

After editing the schema, run `db:generate`, then `pnpm --filter @airline-career-sim/server db:migrate:dev --name <migration-name>` to write a new migration. Commit the generated files and the migration together. Generating, planning and the test suite do not require PostgreSQL to be running.

A database created by the earlier Prisma 7 migration already has these tables. Mark it as matching the schema with `pnpm --filter @airline-career-sim/server exec prisma db sign` instead of running the migration.
