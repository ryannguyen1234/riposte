/**
 * Plans the daily word and daily puzzle ahead of time. Because each day is
 * a row in daily_words, the word is the same for everyone and the archive
 * is a simple query. Picks are shuffled with a fixed seed, so the same
 * database always produces the same schedule.
 */
import type { Kysely } from 'kysely';
import type { Database } from '../db/types.js';

export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Small deterministic shuffle (mulberry32 + Fisher–Yates). */
export function seededShuffle<T>(items: T[], seed: number): T[] {
  const a = items.slice();
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

export async function scheduleDays(
  db: Kysely<Database>, opts: { start: string; days: number; seed?: number },
): Promise<{ dailyWords: number; puzzles: number }> {
  const seed = opts.seed ?? 20270101;
  const usedDaily = new Set((await db.selectFrom('daily_words').select('word_id').execute()).map((r) => r.word_id));
  const takenDays = new Set((await db.selectFrom('daily_words').select('day').execute()).map((r) => r.day));
  const dailyPool = seededShuffle((await dailyReadyWordIds(db)).filter((id) => !usedDaily.has(id)), seed);

  // Puzzle words: 5 to 8 letters, checked and clean, not reused.
  const usedPuzzle = new Set((await db.selectFrom('daily_puzzles').select('word_id').execute()).map((r) => r.word_id));
  const puzzleDays = new Set((await db.selectFrom('daily_puzzles').select('day').execute()).map((r) => r.day));
  const puzzleRows = await db.selectFrom('words').select(['id', 'lemma'])
    .where('status', '=', 'checked').where('is_offensive', '=', 0).orderBy('id').execute();
  const puzzlePool = seededShuffle(
    puzzleRows.filter((r) => r.lemma.length >= 5 && r.lemma.length <= 8 && !usedPuzzle.has(r.id)).map((r) => r.id), seed + 1);

  let dailyWords = 0;
  let puzzles = 0;
  for (let i = 0; i < opts.days; i++) {
    const day = addDays(opts.start, i);
    if (!takenDays.has(day) && dailyPool.length) {
      await db.insertInto('daily_words').values({ day, word_id: dailyPool.shift() as number }).execute();
      dailyWords++;
    }
    if (!puzzleDays.has(day) && puzzlePool.length) {
      await db.insertInto('daily_puzzles').values({ day, word_id: puzzlePool.shift() as number }).execute();
      puzzles++;
    }
  }
  return { dailyWords, puzzles };
}

/** Words that can be the word of the day: checked, not offensive, nothing required missing. */
export async function dailyReadyWordIds(db: Kysely<Database>): Promise<number[]> {
  const rows = await db.selectFrom('words as w')
    .select('w.id')
    .where('w.status', '=', 'checked')
    .where('w.is_offensive', '=', 0)
    // The spec asks for an advanced word each day, so Educated words stay in the games only.
    .where('w.tier', 'in', ['advanced', 'obscure'])
    .where(({ not, exists, selectFrom }) => not(exists(
      selectFrom('word_issues as i').select('i.id')
        .whereRef('i.word_id', '=', 'w.id')
        .where('i.resolved_at', 'is', null)
        .where('i.field', 'in', ['definition', 'pos', 'etymology', 'ipa', 'respelling', 'syllables', 'examples']),
    )))
    .orderBy('w.id')
    .execute();
  return rows.map((r) => r.id);
}
