import type { Kysely } from 'kysely';
import { loadConfig } from '../config.js';
import { createDb } from './database.js';
import { SOURCES } from './sources.js';
import type { Database } from './types.js';

/**
 * Inserts or updates the sources rows. Safe to run any number of times:
 * ON DUPLICATE KEY UPDATE matches on the unique source name.
 */
export async function seedSources(db: Kysely<Database>): Promise<void> {
  for (const s of SOURCES) {
    await db
      .insertInto('sources')
      .values({ ...s, version: null, retrieved_at: null })
      .onDuplicateKeyUpdate({
        url: s.url,
        license: s.license,
        license_url: s.license_url,
        attribution: s.attribution,
      })
      .execute();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const db = createDb(loadConfig().DATABASE_URL);
  try {
    await seedSources(db);
    console.log(`seeded ${SOURCES.length} sources`);
  } finally {
    await db.destroy();
  }
}
