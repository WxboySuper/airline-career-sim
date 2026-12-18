CREATE SCHEMA IF NOT EXISTS "public";

CREATE TABLE "users" (
    "external_auth_id" TEXT NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("external_auth_id")
);

CREATE TABLE "saves" (
    "id" TEXT NOT NULL,
    "owner_auth_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "data" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "saves_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "saves_owner_auth_id_idx" ON "saves"("owner_auth_id");

ALTER TABLE "saves"
ADD CONSTRAINT "saves_owner_auth_id_fkey"
FOREIGN KEY ("owner_auth_id") REFERENCES "users"("external_auth_id")
ON DELETE CASCADE ON UPDATE CASCADE;
