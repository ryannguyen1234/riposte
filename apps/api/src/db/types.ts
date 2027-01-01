import type { ColumnType, Generated } from 'kysely';

/**
 * TypeScript shapes of the tables, used by Kysely to type-check queries.
 * Generated<T> marks columns the database fills in (ids, defaults).
 * DATE columns come back as 'YYYY-MM-DD' strings (see database.ts).
 */
type Tier = 'educated' | 'advanced' | 'obscure';
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type DateString = string;

export interface SourcesTable {
  id: Generated<number>;
  name: string;
  url: string;
  license: string;
  license_url: string;
  attribution: string;
  version: string | null;
  retrieved_at: Date | null;
}

export interface WordsTable {
  id: Generated<number>;
  lemma: string;
  zipf: string | null; // DECIMAL arrives as a string to avoid float rounding
  tier: Tier | null;
  status: Generated<'imported' | 'flagged' | 'checked' | 'excluded'>;
  is_offensive: Generated<number>;
  checked_at: Date | null;
  created_at: Generated<Timestamp>;
}

export interface SensesTable {
  id: Generated<number>;
  word_id: number;
  pos: string;
  definition: string;
  sense_order: number;
  source_id: number;
  source_ref: string | null;
}

export interface EtymologiesTable {
  id: Generated<number>;
  word_id: number;
  text: string;
  source_id: number;
}

export interface PronunciationsTable {
  id: Generated<number>;
  word_id: number;
  ipa: string | null;
  respelling: string | null;
  syllables: string | null;
  syllable_count: number | null;
  region: string | null;
  source_id: number;
}

export interface AudioFilesTable {
  id: Generated<number>;
  word_id: number;
  url: string;
  license: string;
  author: string | null;
  source_id: number;
}

export interface ExamplesTable {
  id: Generated<number>;
  word_id: number;
  sense_id: number | null;
  text: string;
  citation: string | null;
  source_id: number;
}

export interface WordIssuesTable {
  id: Generated<number>;
  word_id: number;
  field:
    | 'definition' | 'pos' | 'etymology' | 'ipa' | 'respelling'
    | 'syllables' | 'audio' | 'examples' | 'frequency' | 'translations' | 'other';
  issue: 'missing' | 'conflict' | 'suspect';
  note: string | null;
  created_at: Generated<Timestamp>;
  resolved_at: Date | null;
}

export interface DailyWordsTable { day: DateString; word_id: number }
export interface DailyPuzzlesTable { day: DateString; word_id: number }

export interface SynonymsTable { word_id: number; synonym_id: number; source_id: number }

export interface ChallengePromptsTable {
  day: DateString;
  slot: number;
  word_id: number;
  prompt_text: string;
}

export interface ChallengeAttemptsTable {
  user_id: number;
  day: DateString;
  slot: number;
  answer: string;
  answer_word_id: number | null;
  points: Generated<number>;
  created_at: Generated<Timestamp>;
}

export interface ImportRunsTable {
  id: Generated<number>;
  source_id: number;
  source_version: string | null;
  file_sha256: string | null;
  status: Generated<'running' | 'succeeded' | 'failed'>;
  started_at: Generated<Timestamp>;
  finished_at: Date | null;
  words_added: Generated<number>;
  words_flagged: Generated<number>;
}

export interface TranslationsTable {
  id: Generated<number>;
  word_id: number;
  lang_code: string;
  lang_name: string;
  text: string;
  romanized: string | null;
  sense_gloss: string | null;
  source_id: number;
}

export interface UserLanguagesTable { user_id: number; lang_code: string }

export interface TranslationBonusesTable {
  user_id: number;
  word_id: number;
  lang_code: string;
  points: number;
  created_at: Generated<Timestamp>;
}

export interface UsersTable {
  id: Generated<number>;
  email: string;
  password_hash: string;
  display_name: string;
  tier_pref: Generated<Tier>;
  created_at: Generated<Timestamp>;
}

export interface SessionsTable {
  token_hash: string;
  user_id: number;
  created_at: Generated<Timestamp>;
  expires_at: Date;
}

export interface UserStatsTable {
  user_id: number;
  points: Generated<number>;
  level: Generated<number>;
  current_streak: Generated<number>;
  longest_streak: Generated<number>;
  last_active_day: DateString | null;
}

export interface PuzzleAttemptsTable {
  user_id: number;
  day: DateString;
  guesses: ColumnType<string[], string, string>;
  solved: Generated<number>;
  tries: Generated<number>;
}

export interface FlashcardStateTable {
  user_id: number;
  word_id: number;
  ease: Generated<string>;
  interval_days: Generated<number>;
  repetitions: Generated<number>;
  lapses: Generated<number>;
  due_at: Date;
}

export interface GameResultsTable {
  id: Generated<number>;
  user_id: number;
  game: 'puzzle' | 'flashcards' | 'spelling' | 'quiz' | 'sentence' | 'challenge' | 'translation';
  word_id: number;
  correct: number;
  points: Generated<number>;
  created_at: Generated<Timestamp>;
}

export interface SentenceAttemptsTable {
  id: Generated<number>;
  user_id: number;
  word_id: number;
  text: string;
  self_rating: number | null;
  created_at: Generated<Timestamp>;
}

export interface MasteredWordsTable {
  user_id: number;
  word_id: number;
  mastered_at: Generated<Timestamp>;
}

export interface Database {
  sources: SourcesTable;
  words: WordsTable;
  senses: SensesTable;
  etymologies: EtymologiesTable;
  pronunciations: PronunciationsTable;
  audio_files: AudioFilesTable;
  examples: ExamplesTable;
  word_issues: WordIssuesTable;
  daily_words: DailyWordsTable;
  daily_puzzles: DailyPuzzlesTable;
  synonyms: SynonymsTable;
  challenge_prompts: ChallengePromptsTable;
  challenge_attempts: ChallengeAttemptsTable;
  import_runs: ImportRunsTable;
  users: UsersTable;
  sessions: SessionsTable;
  user_stats: UserStatsTable;
  puzzle_attempts: PuzzleAttemptsTable;
  flashcard_state: FlashcardStateTable;
  game_results: GameResultsTable;
  sentence_attempts: SentenceAttemptsTable;
  mastered_words: MasteredWordsTable;
  translations: TranslationsTable;
  user_languages: UserLanguagesTable;
  translation_bonuses: TranslationBonusesTable;
}
