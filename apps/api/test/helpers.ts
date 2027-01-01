import { sql, type Kysely } from 'kysely';
import { loadConfig } from '../src/config.js';
import { createDb } from '../src/db/database.js';
import type { Database } from '../src/db/types.js';

/** Tests always use the separate test database, never the dev one. */
export function createTestDb(): Kysely<Database> {
  const url = loadConfig().TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set');
  if (!/_test(\?|$)/.test(url)) throw new Error('TEST_DATABASE_URL must point at a *_test database');
  return createDb(url);
}

export async function listTables(db: Kysely<Database>): Promise<string[]> {
  const { rows } = await sql<{ name: string }>`
    SELECT TABLE_NAME AS name FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME NOT LIKE 'kysely_%'
    ORDER BY TABLE_NAME`.execute(db);
  return rows.map((r) => r.name);
}
