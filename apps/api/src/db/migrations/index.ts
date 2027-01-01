import type { Migration } from 'kysely/migration';
import * as m0001 from './0001_content_tables.js';
import * as m0002 from './0002_user_tables.js';
import * as m0003 from './0003_scoring_import_tables.js';
import * as m0004 from './0004_translation_bonus.js';

/**
 * Migrations are listed here in order instead of read from disk, so the
 * same list works in the CLI, in tests and in a bundled build.
 */
export const migrations: Record<string, Migration> = {
  '0001_content_tables': m0001,
  '0002_user_tables': m0002,
  '0003_scoring_import_tables': m0003,
  '0004_translation_bonus': m0004,
};
