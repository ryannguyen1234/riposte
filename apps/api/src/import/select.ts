/**
 * Stage 2, step 2 helpers: pure functions that decide which extracted words
 * to import first and whether a word is ready to be a daily word. No
 * database here, so every rule is unit-tested on its own.
 */
import type { Tier } from '@riposte/shared';

export interface Candidate {
  lemma: string;
  zipf: number;
  tier: Tier;
  senses: Array<{ pos: string; definition: string; ref: string | null }>;
  etymology: string | null;
  ipa: string | null;
  ipa_region: string | null;
  respelling: string | null;
  syllables: string[] | null;
  audio: { file: string | null; ogg_url: string | null; mp3_url: string | null } | null;
  examples: Array<{ text: string; citation: string | null }>;
  translations: Array<{ lang_code: string; lang_name: string; text: string; romanized: string | null; sense: string | null }>;
  synonyms: string[];
  missing: string[];
}

/** Fields the daily word must show. Audio has a spoken fallback, so it isn't required. */
export const DAILY_REQUIRED = ['etymology', 'ipa', 'respelling', 'syllables', 'examples'] as const;

export function isDailyReady(c: Pick<Candidate, 'missing'>): boolean {
  return DAILY_REQUIRED.every((f) => !c.missing.includes(f));
}

/** Higher is more complete. Used to pick the first words to import. */
export function completeness(c: Candidate): number {
  let score = 0;
  if (c.etymology) score += 2;
  if (c.ipa) score += 2;
  if (c.respelling) score += 1;
  if (c.syllables) score += 1;
  score += Math.min(c.examples.length, 3);
  if (c.translations.length > 0) score += 1;
  if (c.senses.length > 0) score += 1;
  return score;
}

/** Stable pseudo-random order (FNV-1a hash), so ties don't favour early letters. */
export function stableHash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/** The first batch's mix of tiers. */
export const FIRST_BATCH_QUOTA: Record<Tier, number> = { educated: 400, advanced: 350, obscure: 250 };

/**
 * Picks the first batch: every daily-ready word first, then the most
 * complete of the rest, filling each tier's quota. Ties break by a hash of
 * the lemma, so the pick is spread across the alphabet and the same on
 * every run.
 */
export function selectFirstBatch(cands: Candidate[], quota = FIRST_BATCH_QUOTA): Candidate[] {
  const byTier = new Map<Tier, Candidate[]>();
  for (const c of cands) {
    const list = byTier.get(c.tier) ?? [];
    list.push(c);
    byTier.set(c.tier, list);
  }
  const picked: Candidate[] = [];
  for (const [tier, limit] of Object.entries(quota) as Array<[Tier, number]>) {
    const list = (byTier.get(tier) ?? []).slice().sort((a, b) =>
      Number(isDailyReady(b)) - Number(isDailyReady(a)) ||
      completeness(b) - completeness(a) ||
      stableHash(a.lemma) - stableHash(b.lemma));
    picked.push(...list.slice(0, limit));
  }
  return picked;
}

/** Automated checks every imported word must pass. Returns the reasons it fails. */
export function checkCandidate(c: Candidate): string[] {
  const problems: string[] = [];
  if (!/^[a-z]{4,20}$/.test(c.lemma)) problems.push('lemma is not a plain lowercase word');
  if (c.senses.length === 0) problems.push('no definition');
  if (c.senses.some((s) => !s.definition.trim() || !s.pos)) problems.push('empty definition or part of speech');
  if (!(c.zipf > 0 && c.zipf < 3.5)) problems.push('frequency outside the allowed range');
  return problems;
}
