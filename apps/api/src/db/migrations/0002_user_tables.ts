import { type Kysely, sql } from 'kysely';

/**
 * Accounts and progress. Passwords are stored only as Argon2id hashes, and
 * sessions only as SHA-256 hashes of the cookie token, so a leaked database
 * doesn't hand anyone a working login.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE users (
      id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      email          VARCHAR(254) NOT NULL UNIQUE,
      password_hash  VARCHAR(255) NOT NULL,
      display_name   VARCHAR(50) NOT NULL,
      tier_pref      ENUM('educated','advanced','obscure') NOT NULL DEFAULT 'advanced',
      created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE sessions (
      token_hash     CHAR(64) PRIMARY KEY,
      user_id        INT UNSIGNED NOT NULL,
      created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expires_at     DATETIME NOT NULL,
      KEY ix_sessions_user (user_id),
      KEY ix_sessions_expiry (expires_at),
      CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // One summary row per user, updated in the same transaction as each
  // result, so the home screen never has to add up thousands of rows.
  await sql`
    CREATE TABLE user_stats (
      user_id          INT UNSIGNED PRIMARY KEY,
      points           INT UNSIGNED NOT NULL DEFAULT 0,
      level            SMALLINT UNSIGNED NOT NULL DEFAULT 1,
      current_streak   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      longest_streak   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      last_active_day  DATE NULL,
      CONSTRAINT fk_stats_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // The composite primary key is what enforces "one play per day".
  await sql`
    CREATE TABLE puzzle_attempts (
      user_id   INT UNSIGNED NOT NULL,
      day       DATE NOT NULL,
      guesses   JSON NOT NULL,
      solved    BOOLEAN NOT NULL DEFAULT FALSE,
      tries     TINYINT UNSIGNED NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, day),
      CONSTRAINT chk_puzzle_tries CHECK (tries <= 6),
      CONSTRAINT fk_puzzle_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_puzzle_day FOREIGN KEY (day) REFERENCES daily_puzzles(day)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  // Spaced repetition (SM-2). The (user_id, due_at) index makes
  // "which cards are due for this user now?" a fast range scan.
  await sql`
    CREATE TABLE flashcard_state (
      user_id        INT UNSIGNED NOT NULL,
      word_id        INT UNSIGNED NOT NULL,
      ease           DECIMAL(4,2) NOT NULL DEFAULT 2.50,
      interval_days  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      repetitions    SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      lapses         SMALLINT UNSIGNED NOT NULL DEFAULT 0,
      due_at         DATETIME NOT NULL,
      PRIMARY KEY (user_id, word_id),
      KEY ix_flash_due (user_id, due_at),
      CONSTRAINT fk_flash_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_flash_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE game_results (
      id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id     INT UNSIGNED NOT NULL,
      game        ENUM('puzzle','flashcards','spelling','quiz','sentence','challenge') NOT NULL,
      word_id     INT UNSIGNED NOT NULL,
      correct     BOOLEAN NOT NULL,
      points      INT UNSIGNED NOT NULL DEFAULT 0,
      created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY ix_results_user_time (user_id, created_at),
      CONSTRAINT fk_results_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_results_word FOREIGN KEY (word_id) REFERENCES words(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE sentence_attempts (
      id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      user_id      INT UNSIGNED NOT NULL,
      word_id      INT UNSIGNED NOT NULL,
      text         TEXT NOT NULL,
      self_rating  TINYINT UNSIGNED NULL,
      created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT chk_self_rating CHECK (self_rating IS NULL OR self_rating BETWEEN 1 AND 5),
      CONSTRAINT fk_sentence_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_sentence_word FOREIGN KEY (word_id) REFERENCES words(id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);

  await sql`
    CREATE TABLE mastered_words (
      user_id      INT UNSIGNED NOT NULL,
      word_id      INT UNSIGNED NOT NULL,
      mastered_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, word_id),
      CONSTRAINT fk_mastered_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_mastered_word FOREIGN KEY (word_id) REFERENCES words(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  for (const table of [
    'mastered_words', 'sentence_attempts', 'game_results', 'flashcard_state',
    'puzzle_attempts', 'user_stats', 'sessions', 'users',
  ]) {
    await sql`DROP TABLE IF EXISTS ${sql.table(table)}`.execute(db);
  }
}
