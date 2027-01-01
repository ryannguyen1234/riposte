import { type Kysely, sql } from 'kysely';

/**
 * Translation bonus: extra points for knowing a word in another language.
 * Translations come only from Wiktionary's translation tables (CC BY-SA 4.0),
 * each with its source, the same as every other fact. A word with no listed
 * translations simply has no bonus round; nothing is filled in.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE translations (
      id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      word_id      INT UNSIGNED NOT NULL,
      lang_code    VARCHAR(12) NOT NULL,
      lang_name    VARCHAR(60) NOT NULL,
      text         VARCHAR(200) NOT NULL,
      romanized    VARCHAR(200) NULL,
      sense_gloss  VARCHAR(255) NULL,
      source_id    INT UNSIGNED NOT NULL,
      UNIQUE KEY uq_translation (word_id, lang_code, text),
      KEY ix_translations_lang (lang_code, word_id),
      CONSTRAINT fk_tr_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE,
      CONSTRAINT fk_tr_source FOREIGN KEY (source_id) REFERENCES sources(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // Which languages a user wants bonus rounds in.
  await sql`
    CREATE TABLE user_languages (
      user_id    INT UNSIGNED NOT NULL,
      lang_code  VARCHAR(12) NOT NULL,
      PRIMARY KEY (user_id, lang_code),
      CONSTRAINT fk_userlang_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // One bonus per word per language per user: the primary key enforces it,
  // so replaying a round can't farm points.
  await sql`
    CREATE TABLE translation_bonuses (
      user_id     INT UNSIGNED NOT NULL,
      word_id     INT UNSIGNED NOT NULL,
      lang_code   VARCHAR(12) NOT NULL,
      points      INT UNSIGNED NOT NULL,
      created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, word_id, lang_code),
      CONSTRAINT fk_trbonus_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_trbonus_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    ALTER TABLE game_results MODIFY game
      ENUM('puzzle','flashcards','spelling','quiz','sentence','challenge','translation') NOT NULL`.execute(db);

  await sql`
    ALTER TABLE word_issues MODIFY field
      ENUM('definition','pos','etymology','ipa','respelling','syllables',
           'audio','examples','frequency','translations','other') NOT NULL`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DELETE FROM word_issues WHERE field = 'translations'`.execute(db);
  await sql`
    ALTER TABLE word_issues MODIFY field
      ENUM('definition','pos','etymology','ipa','respelling','syllables',
           'audio','examples','frequency','other') NOT NULL`.execute(db);
  await sql`DELETE FROM game_results WHERE game = 'translation'`.execute(db);
  await sql`
    ALTER TABLE game_results MODIFY game
      ENUM('puzzle','flashcards','spelling','quiz','sentence','challenge') NOT NULL`.execute(db);
  for (const table of ['translation_bonuses', 'user_languages', 'translations']) {
    await sql`DROP TABLE IF EXISTS ${sql.table(table)}`.execute(db);
  }
}
