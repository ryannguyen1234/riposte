import { type Kysely, sql } from 'kysely';

/**
 * Word content: every fact we show comes from an open source, and every row
 * points at the source it came from (source_id), so credits are exact.
 * Missing facts are never filled in; they become rows in word_issues.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE sources (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      name          VARCHAR(100) NOT NULL UNIQUE,
      url           VARCHAR(500) NOT NULL,
      license       VARCHAR(100) NOT NULL,
      license_url   VARCHAR(500) NOT NULL,
      attribution   TEXT NOT NULL,
      version       VARCHAR(100) NULL,
      retrieved_at  DATETIME NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // lemma uses a binary collation so "Polish" and "polish" stay distinct.
  await sql`
    CREATE TABLE words (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      lemma         VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
      zipf          DECIMAL(4,2) NULL,
      tier          ENUM('educated','advanced','obscure') NULL,
      status        ENUM('imported','flagged','checked','excluded') NOT NULL DEFAULT 'imported',
      is_offensive  BOOLEAN NOT NULL DEFAULT FALSE,
      checked_at    DATETIME NULL,
      created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_words_lemma (lemma),
      KEY ix_words_status_tier (status, tier)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE senses (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      word_id       INT UNSIGNED NOT NULL,
      pos           VARCHAR(30) NOT NULL,
      definition    TEXT NOT NULL,
      sense_order   SMALLINT UNSIGNED NOT NULL,
      source_id     INT UNSIGNED NOT NULL,
      source_ref    VARCHAR(255) NULL,
      UNIQUE KEY uq_senses_word_order (word_id, sense_order),
      CONSTRAINT fk_senses_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_senses_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE etymologies (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      word_id       INT UNSIGNED NOT NULL,
      text          TEXT NOT NULL,
      source_id     INT UNSIGNED NOT NULL,
      CONSTRAINT fk_etym_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_etym_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE pronunciations (
      id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      word_id         INT UNSIGNED NOT NULL,
      ipa             VARCHAR(100) NULL,
      respelling      VARCHAR(100) NULL,
      syllables       VARCHAR(150) NULL,
      syllable_count  TINYINT UNSIGNED NULL,
      region          VARCHAR(30) NULL,
      source_id       INT UNSIGNED NOT NULL,
      CONSTRAINT fk_pron_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_pron_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // A recording is only stored if its license is known (NOT NULL).
  await sql`
    CREATE TABLE audio_files (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      word_id       INT UNSIGNED NOT NULL,
      url           VARCHAR(500) NOT NULL,
      license       VARCHAR(100) NOT NULL,
      author        VARCHAR(255) NULL,
      source_id     INT UNSIGNED NOT NULL,
      CONSTRAINT fk_audio_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_audio_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE examples (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      word_id       INT UNSIGNED NOT NULL,
      sense_id      INT UNSIGNED NULL,
      text          TEXT NOT NULL,
      citation      VARCHAR(500) NULL,
      source_id     INT UNSIGNED NOT NULL,
      CONSTRAINT fk_ex_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_ex_sense FOREIGN KEY (sense_id) REFERENCES senses(id) ON DELETE SET NULL,
      CONSTRAINT fk_ex_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE word_issues (
      id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      word_id       INT UNSIGNED NOT NULL,
      field         ENUM('definition','pos','etymology','ipa','respelling','syllables',
                         'audio','examples','frequency','other') NOT NULL,
      issue         ENUM('missing','conflict','suspect') NOT NULL,
      note          VARCHAR(500) NULL,
      created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      resolved_at   DATETIME NULL,
      KEY ix_issues_open (word_id, resolved_at),
      CONSTRAINT fk_issues_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // One row per calendar day: the same word for everyone, and the archive
  // is just "SELECT ... ORDER BY day DESC". UNIQUE(word_id) stops repeats.
  await sql`
    CREATE TABLE daily_words (
      day           DATE PRIMARY KEY,
      word_id       INT UNSIGNED NOT NULL,
      UNIQUE KEY uq_daily_word (word_id),
      CONSTRAINT fk_daily_word FOREIGN KEY (word_id) REFERENCES words(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE daily_puzzles (
      day           DATE PRIMARY KEY,
      word_id       INT UNSIGNED NOT NULL,
      CONSTRAINT fk_daily_puzzle_word FOREIGN KEY (word_id) REFERENCES words(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const table of [
    'daily_puzzles', 'daily_words', 'word_issues', 'examples', 'audio_files',
    'pronunciations', 'etymologies', 'senses', 'words', 'sources',
  ]) {
    await sql`DROP TABLE IF EXISTS ${sql.table(table)}`.execute(db);
  }
}
