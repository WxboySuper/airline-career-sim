import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

const schemaUrl = new URL("../prisma/schema.prisma", import.meta.url);
const migrationUrl = new URL(
  "../prisma/migrations/20261218000000_init/migration.sql",
  import.meta.url
);

describe("Prisma save schema", () => {
  it("stores saves as versioned JSONB snapshots owned by external auth users", async () => {
    const [schema, migration] = await Promise.all([
      readFile(schemaUrl, "utf8"),
      readFile(migrationUrl, "utf8")
    ]);

    expect(schema).toContain("model User {");
    expect(schema).toMatch(/externalAuthId\s+String\s+@id @map\("external_auth_id"\)/);
    expect(schema).toContain("model Save {");
    expect(schema).toMatch(/id\s+String\s+@id/);
    expect(schema).toMatch(/ownerAuthId\s+String\s+@map\("owner_auth_id"\)/);
    expect(schema).toMatch(/name\s+String/);
    expect(schema).toMatch(/version\s+Int\s+@default\(1\)/);
    expect(schema).toMatch(/data\s+Json\s+@db\.JsonB/);
    expect(schema).toMatch(/createdAt\s+DateTime\s+@default\(now\(\)\)/);
    expect(schema).toMatch(/updatedAt\s+DateTime\s+@updatedAt/);
    expect(schema).toMatch(/owner\s+User\s+@relation/);

    expect(migration).toContain('CREATE TABLE "users"');
    expect(migration).toContain('"external_auth_id" TEXT NOT NULL');
    expect(migration).toContain('CREATE TABLE "saves"');
    expect(migration).toContain('"data" JSONB NOT NULL');
    expect(migration).toContain('"version" INTEGER NOT NULL DEFAULT 1');
    expect(migration).toContain('"name" TEXT NOT NULL');
    expect(migration).toContain('"created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP');
    expect(migration).toContain('"updated_at" TIMESTAMPTZ(3) NOT NULL');
    expect(migration).toContain(
      'FOREIGN KEY ("owner_auth_id") REFERENCES "users"("external_auth_id")'
    );
    expect(migration).toContain("ON DELETE CASCADE");
  });
});
