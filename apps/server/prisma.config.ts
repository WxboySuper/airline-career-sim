import "dotenv/config";

import { defineConfig } from "prisma/config";

/**
 * Configures Prisma CLI commands for the server's local PostgreSQL database.
 */
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations"
  },
  datasource: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://postgres:postgres@localhost:5432/airline_career_sim?schema=public"
  }
});
