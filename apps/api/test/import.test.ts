import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrateAllDown, migrateToLatest } from '../src/db/migrator.js';
import type { Database } from '../src/db/types.js';
import { importBatch } from '../src/import/load.js';
import { addDays, dailyReadyWordIds, scheduleDays, seededShuffle } from '../src/import/schedule.js';
import { type Candidate, checkCandidate, isDailyReady, selectFirstBatch } from '../src/import/select.js';
import { createTestDb } from './helpers.js';

function cand(lemma: string, over: Partial<Candidate> = {}): Candidate {
  return {
    lemma, zipf: 2.5, tier: 'advanced',
    senses: [{ pos: 'adjective', definition: `definition of ${lemma}`, ref: null }],
    etymology: 'From Latin.', ipa: '/x/', ipa_region: 'US', respelling: 'x', syllables: ['a', 'b'],
    audio: null,
    examples: [1, 2, 3].map((n) => ({ text: `Example ${n} uses ${lemma} in a sentence.`, citation: null })),
    translations: [{ lang_code: 'es', lang_name: 'Spanish', text: `${lemma}-es`, romanized: null, sense: null }],
    synonyms: [], missing: [],
    ...over,
  };
}

describe('selection rules', () => {
  it('calls a word daily-ready only when every required field is present', () => {
    expect(isDailyReady({ missing: [] })).toBe(true);
    expect(isDailyReady({ missing: ['audio', 'translations'] })).toBe(true);
    expect(isDailyReady({ missing: ['examples'] })).toBe(false);
    expect(isDailyReady({ missing: ['respelling'] })).toBe(false);
  });

  it('puts daily-ready words first and respects each tier quota', () => {
    const picked = selectFirstBatch([
      cand('aaaa', { missing: ['etymology'], etymology: null }),
      cand('bbbb'),
      cand('cccc', { tier: 'obscure' }),
    ], { educated: 0, advanced: 1, obscure: 5 });
    expect(picked.map((c) => c.lemma)).toEqual(['bbbb', 'cccc']);
  });

  it('rejects words that fail the automated checks', () => {
    expect(checkCandidate(cand('good'))).toEqual([]);
    expect(checkCandidate(cand('Bad Word'))).toContain('lemma is not a plain lowercase word');
    expect(checkCandidate(cand('none', { senses: [] }))).toContain('no definition');
    expect(checkCandidate(cand('plain', { zipf: 4.2 }))).toContain('frequency outside the allowed range');
  });

  it('shuffles the same way every time for the same seed', () => {
    expect(seededShuffle([1, 2, 3, 4, 5, 6], 7)).toEqual(seededShuffle([1, 2, 3, 4, 5, 6], 7));
    expect(seededShuffle([1, 2, 3, 4, 5, 6], 7).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
  });
});

describe('importing into MySQL', () => {
  let db: Kysely<Database>;

  beforeAll(async () => {
    db = createTestDb();
    await migrateAllDown(db);
    await migrateToLatest(db);
  });
  afterAll(async () => { await db?.destroy(); });

  it('imports words with their sources and records missing data as issues', async () => {
    const result = await importBatch(db, [
      cand('sagacious', { synonyms: ['perspicacious'] }),
      cand('perspicacious', { synonyms: ['sagacious'] }),
      cand('xeric', { tier: 'obscure', zipf: 1.6, examples: [], respelling: null,
        missing: ['respelling', 'examples'], audio: { file: 'x.ogg', ogg_url: 'u', mp3_url: null } }),
      cand('Nope'),
    ], { sha256: 'a'.repeat(64), version: '2026-10-01' });

    expect(result.added).toBe(3);
    expect(result.rejected.map((r) => r.lemma)).toEqual(['Nope']);

    const run = await db.selectFrom('import_runs').selectAll().where('id', '=', result.runId).executeTakeFirstOrThrow();
    expect(run.status).toBe('succeeded');
    expect(run.words_added).toBe(3);

    const xeric = await db.selectFrom('words').select('id').where('lemma', '=', 'xeric').executeTakeFirstOrThrow();
    const issues = await db.selectFrom('word_issues').select(['field', 'note']).where('word_id', '=', xeric.id).orderBy('field').execute();
    expect(issues.map((i) => i.field).sort()).toEqual(['audio', 'examples', 'respelling']);
    expect(issues.find((i) => i.field === 'audio')?.note).toMatch(/license/);

    // every content row points at Wiktionary
    const sources = await db.selectFrom('senses').innerJoin('sources', 'sources.id', 'senses.source_id')
      .select('sources.name').distinct().execute();
    expect(sources.map((s) => s.name)).toEqual(['Wiktionary']);

    const syn = await db.selectFrom('synonyms').selectAll().execute();
    expect(syn).toHaveLength(2);
    expect(await db.selectFrom('translations').select('id').execute()).toHaveLength(3);
  });

  it('skips words already imported when run again', async () => {
    const again = await importBatch(db, [cand('sagacious')]);
    expect(again.added).toBe(0);
  });

  it('schedules only daily-ready words, one per day, without repeats', async () => {
    const ready = await dailyReadyWordIds(db);
    expect(ready).toHaveLength(2); // xeric is missing required fields
    const result = await scheduleDays(db, { start: '2027-01-01', days: 5 });
    expect(result.dailyWords).toBe(2); // only two eligible words exist
    const rows = await db.selectFrom('daily_words').selectAll().orderBy('day').execute();
    expect(rows.map((r) => r.day)).toEqual(['2027-01-01', '2027-01-02']);
    const again = await scheduleDays(db, { start: '2027-01-01', days: 5 });
    expect(again.dailyWords).toBe(0);
  });
});
