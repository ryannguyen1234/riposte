import { type Kysely, sql } from 'kysely';

/** The daily challenge (rarity scoring) and the record of automatic imports. */
export async function up(db: Kysely<unknown>): Promise<void> {
  // Accepted answers for the daily challenge, taken from WordNet and
  // Wiktionary synonym lists.
  await sql`
    CREATE TABLE synonyms (
      word_id      INT UNSIGNED NOT NULL,
      synonym_id   INT UNSIGNED NOT NULL,
      source_id    INT UNSIGNED NOT NULL,
      PRIMARY KEY (word_id, synonym_id),
      CONSTRAINT chk_synonym_not_self CHECK (word_id <> synonym_id),
      CONSTRAINT fk_syn_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_syn_synonym FOREIGN KEY (synonym_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_syn_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE challenge_prompts (
      day          DATE NOT NULL,
      slot         TINYINT UNSIGNED NOT NULL,
      word_id      INT UNSIGNED NOT NULL,
      prompt_text  VARCHAR(255) NOT NULL,
      PRIMARY KEY (day, slot),
      CONSTRAINT chk_challenge_slot CHECK (slot BETWEEN 1 AND 5),
      CONSTRAINT fk_challenge_word FOREIGN KEY (word_id) REFERENCES words(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // One try per prompt per user, enforced by the primary key.
  await sql`
    CREATE TABLE challenge_attempts (
      user_id         INT UNSIGNED NOT NULL,
      day             DATE NOT NULL,
      slot            TINYINT UNSIGNED NOT NULL,
      answer          VARCHAR(100) NOT NULL,
      answer_word_id  INT UNSIGNED NULL,
      points          INT UNSIGNED NOT NULL DEFAULT 0,
      created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, day, slot),
      CONSTRAINT fk_attempt_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_attempt_prompt FOREIGN KEY (day, slot) REFERENCES challenge_prompts(day, slot),
      CONSTRAINT fk_attempt_answer FOREIGN KEY (answer_word_id) REFERENCES words(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE import_runs (
      id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      source_id       INT UNSIGNED NOT NULL,
      source_version  VARCHAR(100) NULL,
      file_sha256     CHAR(64) NULL,
      status          ENUM('running','succeeded','failed') NOT NULL DEFAULT 'running',
      started_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      finished_at     DATETIME NULL,
      words_added     INT UNSIGNED NOT NULL DEFAULT 0,
      words_flagged   INT UNSIGNED NOT NULL DEFAULT 0,
      CONSTRAINT fk_import_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const table of ['import_runs', 'challenge_attempts', 'challenge_prompts', 'synonyms']) {
    await sql`DROP TABLE IF EXISTS ${sql.table(table)}`.execute(db);
  }
}
