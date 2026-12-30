import "dotenv/config";

import { defineConfig as ormConfig } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";

export default definePrismaConfig({
  orm: ormConfig({
    contract: "src/prisma/contract.prisma",
    db: {
      connection:
        process.env.DATABASE_URL ??
        "postgresql://postgres:postgres@localhost:5432/airline_career_sim?schema=public"
    },
    migrations: { dir: "migrations" }
  })
});
