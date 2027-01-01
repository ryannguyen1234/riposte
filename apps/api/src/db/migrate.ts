import { loadConfig } from '../config.js';
import { createDb } from './database.js';
import { createMigrator, migrateToLatest } from './migrator.js';

/** CLI: `npm run migrate` (up to latest) or `npm run migrate:down` (one step back). */
const direction = process.argv[2] ?? 'up';
const db = createDb(loadConfig().DATABASE_URL);

try {
  if (direction === 'down') {
    const { error, results } = await createMigrator(db).migrateDown();
    if (error) throw error;
    for (const r of results ?? []) console.log(`rolled back ${r.migrationName}`);
  } else {
    const applied = await migrateToLatest(db);
    console.log(applied.length ? `applied: ${applied.join(', ')}` : 'already up to date');
  }
} finally {
  await db.destroy();
}
