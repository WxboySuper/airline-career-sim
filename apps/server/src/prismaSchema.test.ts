import { readdir, readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";
import { z } from "zod";

const contractUrl = new URL("./prisma/contract.prisma", import.meta.url);
const migrationsUrl = new URL("../migrations/app/", import.meta.url);

const operationsSchema = z.array(z.object({ execute: z.array(z.object({ sql: z.string() })) }));

/** Reads the SQL every committed migration runs, in migration order. */
async function readMigrationSql(): Promise<string> {
  const directories = (await readdir(migrationsUrl, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && /^\d{8}T\d{4}_/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  const migrations = await Promise.all(
    directories.map(async (directory) => {
      const file = new URL(`${directory}/ops.json`, migrationsUrl);
      return operationsSchema.parse(JSON.parse(await readFile(file, "utf8")));
    })
  );

  return migrations
    .flat()
    .flatMap((operation) => operation.execute.map((step) => step.sql))
    .join("\n");
}

describe("Prisma save schema", () => {
  it("stores saves as versioned JSONB snapshots owned by external auth users", async () => {
    const [contract, sql] = await Promise.all([
      readFile(contractUrl, "utf8"),
      readMigrationSql()
    ]);

    expect(contract).toContain("model User {");
    expect(contract).toMatch(/externalAuthId\s+String\s+@id @map\("external_auth_id"\)/);
    expect(contract).toContain("model Save {");
    expect(contract).toMatch(/id\s+String\s+@id/);
    expect(contract).toMatch(/ownerAuthId\s+String\s+@map\("owner_auth_id"\)/);
    expect(contract).toMatch(/name\s+String/);
    expect(contract).toMatch(/version\s+Int\s+@default\(1\)/);
    expect(contract).toMatch(/data\s+Json\(storage: jsonb\)/);
    expect(contract).toMatch(/createdAt\s+DateTime\s+@default\(now\(\)\)/);
    expect(contract).toMatch(/updatedAt\s+temporal\.UpdatedAt/);
    expect(contract).toMatch(/owner\s+User\s+@relation/);

    expect(sql).toContain('CREATE TABLE "public"."users"');
    expect(sql).toContain('"external_auth_id" text NOT NULL');
    expect(sql).toContain('CREATE TABLE "public"."saves"');
    expect(sql).toContain('"data" jsonb NOT NULL');
    expect(sql).toContain('"version" int4 DEFAULT 1 NOT NULL');
    expect(sql).toContain('"name" text NOT NULL');
    expect(sql).toContain('"created_at" timestamptz(3) DEFAULT (now()) NOT NULL');
    expect(sql).toContain('"updated_at" timestamptz(3) NOT NULL');
    expect(sql).toContain('CREATE INDEX "saves_owner_auth_id_idx"');
    expect(sql).toMatch(
      /FOREIGN KEY \("owner_auth_id"\)\s+REFERENCES "public"\."users" \("external_auth_id"\)/
    );
    expect(sql).toContain("ON DELETE CASCADE");
    expect(sql).toContain("ON UPDATE CASCADE");
  });
});
