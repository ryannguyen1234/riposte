/**
 * Stage 2, step 2: load extracted words into MySQL.
 *
 *   npm run import -- <candidates.jsonl> [--sha256 <hash>] [--version <dump date>]
 *
 * Picks the first batch (see select.ts), runs the automated checks, then
 * inserts each word and everything known about it in one transaction, so a
 * word is either fully imported or not at all. Every content row carries
 * Wiktionary's source_id. Each missing field becomes an open word_issues
 * row. The whole run is recorded in import_runs.
 */
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Kysely, Transaction } from 'kysely';
import { loadConfig } from '../config.js';
import { createDb } from '../db/database.js';
import { seedSources } from '../db/seed.js';
import type { Database } from '../db/types.js';
import { type Candidate, checkCandidate, isDailyReady, selectFirstBatch } from './select.js';
import { scheduleDays } from './schedule.js';

type Db = Kysely<Database> | Transaction<Database>;

const ISSUE_NOTES: Record<string, string> = {
  etymology: 'Wiktionary lists no etymology',
  ipa: 'Wiktionary lists no IPA pronunciation',
  respelling: 'Wiktionary lists no phonetic respelling (enPR)',
  syllables: 'Wiktionary lists no syllable breaks',
  examples: 'fewer than three usable example sentences',
  translations: 'Wiktionary lists no translations',
};

export async function readCandidates(path: string): Promise<Candidate[]> {
  const out: Candidate[] = [];
  const lines = createInterface({ input: createReadStream(path, 'utf8'), crlfDelay: Infinity });
  for await (const line of lines) if (line.trim()) out.push(JSON.parse(line) as Candidate);
  return out;
}

async function insertWord(trx: Db, c: Candidate, sourceId: number): Promise<{ wordId: number; issues: number }> {
  const res = await trx.insertInto('words').values({
    lemma: c.lemma,
    zipf: c.zipf.toFixed(2),
    tier: c.tier,
    status: 'checked',
    checked_at: new Date(),
  }).executeTakeFirstOrThrow();
  const wordId = Number(res.insertId);

  let order = 1;
  for (const s of c.senses) {
    await trx.insertInto('senses').values({
      word_id: wordId, pos: s.pos, definition: s.definition, sense_order: order++,
      source_id: sourceId, source_ref: s.ref,
    }).execute();
  }
  if (c.etymology) {
    await trx.insertInto('etymologies').values({ word_id: wordId, text: c.etymology, source_id: sourceId }).execute();
  }
  if (c.ipa || c.respelling || c.syllables) {
    await trx.insertInto('pronunciations').values({
      word_id: wordId,
      ipa: c.ipa,
      respelling: c.respelling,
      syllables: c.syllables ? c.syllables.join('·') : null,
      syllable_count: c.syllables ? c.syllables.length : null,
      region: c.ipa_region,
      source_id: sourceId,
    }).execute();
  }
  for (const e of c.examples.slice(0, 3)) {
    await trx.insertInto('examples').values({
      word_id: wordId, sense_id: null, text: e.text, citation: e.citation?.slice(0, 500) ?? null, source_id: sourceId,
    }).execute();
  }
  for (const t of c.translations) {
    await trx.insertInto('translations').values({
      word_id: wordId, lang_code: t.lang_code.slice(0, 12), lang_name: t.lang_name.slice(0, 60),
      text: t.text.slice(0, 200), romanized: t.romanized?.slice(0, 200) ?? null,
      sense_gloss: t.sense?.slice(0, 255) ?? null, source_id: sourceId,
    }).onDuplicateKeyUpdate({ sense_gloss: (eb) => eb.ref('sense_gloss') }).execute();
  }

  // Missing facts are recorded, never filled in.
  let issues = 0;
  for (const field of c.missing) {
    if (field === 'audio') continue; // handled below
    await trx.insertInto('word_issues').values({
      word_id: wordId, field: field as never, issue: 'missing', note: ISSUE_NOTES[field] ?? null,
    }).execute();
    issues++;
  }
  // Recordings are only stored once their Wikimedia Commons license is
  // confirmed. Until then the app uses the phone's spoken voice.
  await trx.insertInto('word_issues').values({
    word_id: wordId, field: 'audio', issue: 'missing',
    note: c.audio ? 'recording found; license on Wikimedia Commons not yet confirmed' : 'no recording listed',
  }).execute();
  issues++;
  return { wordId, issues };
}

export async function importBatch(
  db: Kysely<Database>, candidates: Candidate[],
  meta: { sha256?: string; version?: string } = {},
): Promise<{ added: number; flagged: number; rejected: Array<{ lemma: string; problems: string[] }>; runId: number }> {
  await seedSources(db);
  const source = await db.selectFrom('sources').select('id').where('name', '=', 'Wiktionary').executeTakeFirstOrThrow();
  const run = await db.insertInto('import_runs').values({
    source_id: source.id, source_version: meta.version ?? null, file_sha256: meta.sha256 ?? null,
  }).executeTakeFirstOrThrow();
  const runId = Number(run.insertId);

  const existing = new Set((await db.selectFrom('words').select('lemma').execute()).map((r) => r.lemma));
  const batch = selectFirstBatch(candidates.filter((c) => !existing.has(c.lemma)));
  const rejected: Array<{ lemma: string; problems: string[] }> = [];
  let added = 0;
  let flagged = 0;

  try {
    for (const c of batch) {
      const problems = checkCandidate(c);
      if (problems.length) { rejected.push({ lemma: c.lemma, problems }); continue; }
      const { issues } = await db.transaction().execute((trx) => insertWord(trx, c, source.id));
      added++;
      if (issues > 1) flagged++;
    }

    // Synonyms: only link words that are both in the database.
    const ids = new Map((await db.selectFrom('words').select(['id', 'lemma']).execute()).map((r) => [r.lemma, r.id]));
    for (const c of batch) {
      const wordId = ids.get(c.lemma);
      if (!wordId) continue;
      for (const s of c.synonyms) {
        const synId = ids.get(s);
        if (synId && synId !== wordId) {
          await db.insertInto('synonyms').values({ word_id: wordId, synonym_id: synId, source_id: source.id })
            .onDuplicateKeyUpdate({ source_id: source.id }).execute();
        }
      }
    }

    await db.updateTable('import_runs').set({
      status: 'succeeded', finished_at: new Date(), words_added: added, words_flagged: flagged,
    }).where('id', '=', runId).execute();
  } catch (err) {
    await db.updateTable('import_runs').set({ status: 'failed', finished_at: new Date() }).where('id', '=', runId).execute();
    throw err;
  }
  return { added, flagged, rejected, runId };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const path = args[0];
  if (!path) throw new Error('usage: npm run import -- <candidates.jsonl> [--sha256 H] [--version V]');
  const flag = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  const db = createDb(loadConfig().DATABASE_URL);
  try {
    const candidates = await readCandidates(path);
    const result = await importBatch(db, candidates, { sha256: flag('--sha256'), version: flag('--version') });
    console.log(`import run ${result.runId}: added ${result.added}, with open issues ${result.flagged}, rejected ${result.rejected.length}`);
    const scheduled = await scheduleDays(db, { start: flag('--start') ?? '2027-01-01', days: 60 });
    console.log(`scheduled ${scheduled.dailyWords} daily words and ${scheduled.puzzles} puzzles`);
    const ready = candidates.filter(isDailyReady).length;
    console.log(`daily-ready words in the full candidate list: ${ready}`);
  } finally {
    await db.destroy();
  }
}
