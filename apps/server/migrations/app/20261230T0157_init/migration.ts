#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/593b920875daa690c02deabf2bfd7f6daa0c996e8963bd8335ae4c8f5744ecfa/contract';
import endContract from '../../snapshots/593b920875daa690c02deabf2bfd7f6daa0c996e8963bd8335ae4c8f5744ecfa/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'saves',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('data', 'jsonb', { notNull: true, codecRef: { codecId: 'pg/jsonb@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('owner_auth_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('version', 'int4', {
            notNull: true,
            default: lit(1),
            codecRef: { codecId: 'pg/int4@1' },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'users',
        columns: [
          col('external_auth_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [primaryKey(['external_auth_id'])],
      }),
      this.createIndex({
        schema: 'public',
        table: 'saves',
        index: 'saves_owner_auth_id_idx',
        columns: ['owner_auth_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'saves',
        foreignKey: {
          name: 'saves_owner_auth_id_fkey',
          columns: ['owner_auth_id'],
          references: { schema: 'public', table: 'users', columns: ['external_auth_id'] },
          onDelete: 'cascade',
          onUpdate: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
