import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrateAllDown, migrateToLatest } from '../src/db/migrator.js';
import { seedSources } from '../src/db/seed.js';
import type { Database } from '../src/db/types.js';
import { createTestDb, listTables } from './helpers.js';

const EXPECTED_TABLES = [
  'audio_files', 'challenge_attempts', 'challenge_prompts', 'daily_puzzles',
  'daily_words', 'etymologies', 'examples', 'flashcard_state', 'game_results',
  'import_runs', 'mastered_words', 'pronunciations', 'puzzle_attempts',
  'senses', 'sentence_attempts', 'sessions', 'sources', 'synonyms',
  'translation_bonuses', 'translations', 'user_languages',
  'user_stats', 'users', 'word_issues', 'words',
];

let db: Kysely<Database>;

beforeAll(async () => {
  db = createTestDb();
  await migrateAllDown(db); // start clean even if an earlier run crashed
  await migrateToLatest(db);
  await seedSources(db);
});

afterAll(async () => {
  await db.destroy();
});

async function addWord(lemma: string): Promise<number> {
  const result = await db.insertInto('words').values({ lemma, zipf: '2.10', tier: 'advanced' }).executeTakeFirstOrThrow();
  return Number(result.insertId);
}

describe('schema', () => {
  it('creates all 25 tables', async () => {
    expect(await listTables(db)).toEqual(EXPECTED_TABLES);
  });

  it('wires every content row to a source with a foreign key', async () => {
    const { rows } = await sql<{ table_name: string }>`
      SELECT TABLE_NAME AS table_name FROM information_schema.KEY_COLUMN_USAGE
      WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME = 'source_id'
        AND REFERENCED_TABLE_NAME = 'sources'
      ORDER BY TABLE_NAME`.execute(db);
    expect(rows.map((r) => r.table_name)).toEqual([
      'audio_files', 'etymologies', 'examples', 'import_runs', 'pronunciations', 'senses', 'synonyms',
      'translations',
    ]);
  });
});

describe('constraints', () => {
  it('keeps lemmas unique but case-sensitive', async () => {
    await addWord('polish');
    await addWord('Polish');
    await expect(addWord('polish')).rejects.toThrow(/Duplicate entry/);
  });

  it('never schedules the same word of the day twice', async () => {
    const id = await addWord('perspicacious');
    await db.insertInto('daily_words').values({ day: '2027-01-01', word_id: id }).execute();
    await expect(
      db.insertInto('daily_words').values({ day: '2027-01-02', word_id: id }).execute(),
    ).rejects.toThrow(/Duplicate entry/);
    const row = await db.selectFrom('daily_words').selectAll().where('word_id', '=', id).executeTakeFirstOrThrow();
    expect(row.day).toBe('2027-01-01'); // a plain date string, not shifted by time zone
  });

  it('limits the daily puzzle to six tries and one play per day', async () => {
    const wordId = await addWord('xeric');
    await db.insertInto('daily_puzzles').values({ day: '2027-01-01', word_id: wordId }).execute();
    const user = await db
      .insertInto('users')
      .values({ email: 'test@example.com', password_hash: 'x', display_name: 'Test' })
      .executeTakeFirstOrThrow();
    const userId = Number(user.insertId);

    await expect(
      db.insertInto('puzzle_attempts')
        .values({ user_id: userId, day: '2027-01-01', guesses: '[]', tries: 7 })
        .execute(),
    ).rejects.toThrow(/chk_puzzle_tries/);

    await db.insertInto('puzzle_attempts')
      .values({ user_id: userId, day: '2027-01-01', guesses: '["xylem"]', tries: 1 })
      .execute();
    await expect(
      db.insertInto('puzzle_attempts')
        .values({ user_id: userId, day: '2027-01-01', guesses: '[]', tries: 0 })
        .execute(),
    ).rejects.toThrow(/Duplicate entry/);
  });

  it('refuses a content row whose source does not exist', async () => {
    const wordId = await addWord('sesquipedalian');
    await expect(
      db.insertInto('senses')
        .values({ word_id: wordId, pos: 'adjective', definition: 'x', sense_order: 1, source_id: 9999 })
        .execute(),
    ).rejects.toThrow(/foreign key constraint fails/);
  });

  it('deletes a word’s senses and issues along with it', async () => {
    const wordId = await addWord('defenestrate');
    const wiktionary = await db.selectFrom('sources').select('id').where('name', '=', 'Wiktionary').executeTakeFirstOrThrow();
    await db.insertInto('senses')
      .values({ word_id: wordId, pos: 'verb', definition: 'test definition', sense_order: 1, source_id: wiktionary.id })
      .execute();
    await db.insertInto('word_issues').values({ word_id: wordId, field: 'audio', issue: 'missing' }).execute();

    await db.deleteFrom('words').where('id', '=', wordId).execute();

    const senses = await db.selectFrom('senses').select('id').where('word_id', '=', wordId).execute();
    const issues = await db.selectFrom('word_issues').select('id').where('word_id', '=', wordId).execute();
    expect(senses).toHaveLength(0);
    expect(issues).toHaveLength(0);
  });

  it('stops a word being listed as its own synonym', async () => {
    const wordId = await addWord('loquacious');
    const wordnet = await db.selectFrom('sources').select('id').where('name', '=', 'Open English WordNet').executeTakeFirstOrThrow();
    await expect(
      db.insertInto('synonyms').values({ word_id: wordId, synonym_id: wordId, source_id: wordnet.id }).execute(),
    ).rejects.toThrow(/chk_synonym_not_self/);
  });
});

describe('translation bonus', () => {
  it('gives one bonus per word, language and user', async () => {
    const wordId = await addWord('sagacious');
    const user = await db.insertInto('users')
      .values({ email: 'bonus@example.com', password_hash: 'x', display_name: 'Bonus' })
      .executeTakeFirstOrThrow();
    const userId = Number(user.insertId);
    await db.insertInto('translation_bonuses').values({ user_id: userId, word_id: wordId, lang_code: 'es', points: 15 }).execute();
    await db.insertInto('translation_bonuses').values({ user_id: userId, word_id: wordId, lang_code: 'fr', points: 15 }).execute();
    await expect(
      db.insertInto('translation_bonuses').values({ user_id: userId, word_id: wordId, lang_code: 'es', points: 15 }).execute(),
    ).rejects.toThrow(/Duplicate entry/);
  });

  it('keeps each translation once per word and language', async () => {
    const wordId = await addWord('laconic');
    const wiktionary = await db.selectFrom('sources').select('id').where('name', '=', 'Wiktionary').executeTakeFirstOrThrow();
    const row = { word_id: wordId, lang_code: 'es', lang_name: 'Spanish', text: 'lacónico', source_id: wiktionary.id };
    await db.insertInto('translations').values(row).execute();
    await expect(db.insertInto('translations').values(row).execute()).rejects.toThrow(/Duplicate entry/);
  });
});

describe('rollback', () => {
  it('migrates all the way down and back up cleanly', async () => {
    await migrateAllDown(db);
    expect(await listTables(db)).toEqual([]);
    await migrateToLatest(db);
    expect(await listTables(db)).toEqual(EXPECTED_TABLES);
  });
});
