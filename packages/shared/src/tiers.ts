/**
 * Difficulty tiers and rarity points, shared by the API and the web app.
 *
 * Rarity comes from a word's Zipf score in the wordfreq data: log10 of how
 * often the word appears per billion words. Lower means rarer. A word at 3.0
 * shows up about once per million words; a word at 1.0, about once per
 * hundred million.
 *
 * The cutoffs below are the starting values from the plan. They live here,
 * in one place, so tuning them later is a one-line change.
 */

export const TIERS = ['educated', 'advanced', 'obscure'] as const;
export type Tier = (typeof TIERS)[number];

/** Words at or above this score are too common for Riposte. */
export const COMMON_CUTOFF = 3.5;

export function tierForZipf(zipf: number): Tier | null {
  if (!Number.isFinite(zipf)) return null;
  if (zipf >= COMMON_CUTOFF) return null; // too common: dropped
  if (zipf >= 2.8) return 'educated';
  if (zipf >= 2.0) return 'advanced';
  return 'obscure';
}

/** Rarity bands for scoring: a rarer correct answer earns more. */
const POINT_BANDS: ReadonlyArray<{ min: number; points: number }> = [
  { min: 2.8, points: 10 },
  { min: 2.4, points: 25 },
  { min: 2.0, points: 50 },
  { min: 1.5, points: 75 },
  { min: -Infinity, points: 100 },
];

export function pointsForZipf(zipf: number): number {
  if (!Number.isFinite(zipf) || zipf >= COMMON_CUTOFF) return 0;
  const band = POINT_BANDS.find((b) => zipf >= b.min);
  return band ? band.points : 0;
}
