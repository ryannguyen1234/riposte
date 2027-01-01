import { loadConfig } from '../config.js';
import { createDb } from './database.js';
import { migrateAllDown, migrateToLatest } from './migrator.js';
import { seedSources } from './seed.js';

/** CLI: `npm run db:reset` drops every table and rebuilds them, empty. Dev only. */
const config = loadConfig();
if (process.env.NODE_ENV === 'production') throw new Error('refusing to reset a production database');
const db = createDb(config.DATABASE_URL);
try {
  await migrateAllDown(db);
  await migrateToLatest(db);
  await seedSources(db);
  console.log('database reset: all tables rebuilt and sources seeded');
} finally {
  await db.destroy();
}
