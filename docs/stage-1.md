# Stage 1 walkthrough: skeleton and database

This stage sets up the project and builds the whole database, all 22 tables,
before any features exist. The point is that every later stage (import,
word of the day, games, scoring) writes into a schema that already enforces
the rules.

## 1. The shape of the project

It is one git repository with three packages, linked by npm workspaces:

- `apps/api`: the Node.js server (Fastify) and everything that talks to MySQL.
- `apps/web`: the Vue 3 site, built with Vite.
- `packages/shared`: plain TypeScript rules that both sides import, such as
  which tier a word belongs to and how many points it is worth.

**Why a monorepo:** the web app and API share types and rules without
publishing a package, and one `npm test` runs everything.

## 2. How a request flows

Browser → Vue app → `fetch('/api/credits')` → Vite's dev proxy → Fastify
route → Kysely query → MySQL → JSON back.

`apps/api/src/app.ts` builds the Fastify app **without starting it**.
`server.ts` starts it on a port; the tests call `buildApp()` with the test
database and send fake requests with `app.inject()`. That separation is what
makes the API testable without opening a network port.

## 3. The database

### Migrations

The tables are created by three migration files in
`apps/api/src/db/migrations/`:

1. `0001_content_tables`: words and everything we know about them.
2. `0002_user_tables`: accounts and progress.
3. `0003_scoring_import_tables`: the daily challenge and import history.

Each file has an `up` (create) and a `down` (drop). Kysely's `Migrator`
records which ones ran in its own table, so `npm run migrate` only applies
new ones. A test migrates all the way down and back up to prove the `down`
steps work.

The DDL is written as plain SQL inside Kysely's `sql` template tag, so you
can read the exact `CREATE TABLE` statements in an interview.

### The design rules, and where the schema enforces them

| Rule from the plan | How the database enforces it |
|---|---|
| Every fact is credited | Content tables have `source_id NOT NULL` with a foreign key to `sources`. A row can't exist without a real source. |
| Never invent data | Missing facts aren't filled in; they become rows in `word_issues` (`field`, `issue` = missing / conflict / suspect). |
| Same word for everyone, daily | `daily_words.day` is the primary key, so each date has exactly one word. `UNIQUE(word_id)` stops a word being repeated. |
| Puzzle: six tries, once a day | `puzzle_attempts` has `PRIMARY KEY (user_id, day)` and `CHECK (tries <= 6)`. |
| Audio only with a known license | `audio_files.license` is `NOT NULL`. |
| Deleting a word cleans up | Child tables use `ON DELETE CASCADE`, so its senses, examples and issues go with it. |
| A word isn't its own synonym | `CHECK (word_id <> synonym_id)` on `synonyms`. |
| Daily challenge: one try per prompt | `challenge_attempts` has `PRIMARY KEY (user_id, day, slot)`. |

### Choices worth explaining

- **Composite primary keys** (`flashcard_state(user_id, word_id)`,
  `puzzle_attempts(user_id, day)`) model "one row per pair" directly, with no
  extra id column, and the database rejects duplicates for free.
- **Indexes match the questions the app asks.** `flashcard_state` has an
  index on `(user_id, due_at)` because the flashcard screen asks "which of
  this user's cards are due now?", which becomes a fast range scan.
- **`lemma` uses a binary collation** (`utf8mb4_bin`), so "Polish" and
  "polish" are different words. MySQL's default collation would treat them
  as the same and block one of them.
- **`zipf` is `DECIMAL(4,2)`, not `FLOAT`,** so a score of 2.80 is exactly
  2.80 and a tier boundary never flips because of float rounding.
- **DATE columns come back as strings** (`dateStrings: ['DATE']` in
  `database.ts`). A JavaScript `Date` carries a time zone, and turning
  `2027-01-01` into a Date can shift it to December 31 on some servers.
- **`user_stats` is a summary table.** Points and streaks are updated in the
  same transaction as each game result, so the home screen reads one row
  instead of adding up thousands. The trade-off is keeping the two in step,
  which the transaction handles.
- **Passwords and sessions are stored only as hashes** (Argon2id for
  passwords in stage 4, SHA-256 for session tokens), so a leaked database
  gives nobody a working login.

### Typed queries

`apps/api/src/db/types.ts` describes every table to Kysely. A query like
`db.selectFrom('sources').select(['name', 'license'])` is checked by the
TypeScript compiler, so a misspelled column is a build error, not a crash in
production. `Generated<T>` marks columns the database fills in, like
auto-increment ids and defaults, so inserts don't have to supply them.

## 4. Configuration

`apps/api/src/config.ts` reads environment variables once and validates them
with Zod. If `DATABASE_URL` is missing or isn't a URL, the server refuses to
start and says why. Tests use a separate `TEST_DATABASE_URL`, and the test
helper refuses any database whose name doesn't end in `_test`, so the tests
can never wipe the real data.

One detail in `database.ts`: MySQL 8's default login method needs the
server's public key when the connection isn't encrypted. Fetching that key is
allowed only for a database on the same machine; a remote database has to
use TLS.

## 5. Shared rules

`packages/shared/src/tiers.ts` turns a word's frequency (its Zipf score) into
a tier and into rarity points:

- 3.5 and above: too common, dropped
- 2.8 to 3.5: Educated, 10 points
- 2.4 to 2.8: Advanced, 25 points
- 2.0 to 2.4: Advanced, 50 points
- 1.5 to 2.0: Obscure, 75 points
- below 1.5: Obscure, 100 points

They are pure functions with no database or network, so they are tested at
every boundary value. The cutoffs live in one file so tuning them later is a
one-line change.

## 6. Tests (18, all passing)

- `packages/shared/test/tiers.test.ts` (5): tier and point boundaries.
- `apps/api/test/migrations.test.ts` (9): all 22 tables exist; content tables
  link to `sources`; each constraint above rejects bad data; cascade deletes
  work; migrations go down and back up cleanly. These run against a real
  MySQL test database, not a mock, because the constraints are the thing
  being tested.
- `apps/api/test/app.test.ts` (2): `/health` reports the database as up;
  `/api/credits` lists each source once, even after seeding twice.
- `apps/web/test/App.test.ts` (2): the page shows the credits the API
  returns, and shows an error message when the API is down.

`.github/workflows/ci.yml` runs the type checks and all tests against a
MySQL container on every push, once the code is on GitHub.

## Questions an interviewer might ask

- **Why Kysely instead of an ORM like Prisma?** Kysely is a typed SQL
  builder: you still write SQL concepts (joins, indexes, transactions), and
  the compiler checks them. An ORM hides the SQL, which makes tuning harder
  and explaining the database layer vaguer.
- **Why put rules in the database and not only in code?** Code has bugs and
  there will be more than one writer (the API, the import job). A `CHECK`,
  `UNIQUE` or foreign key holds no matter who writes.
- **How would you add a column later?** A new migration file (`0004_...`)
  with `ALTER TABLE` in `up` and the reverse in `down`. Old migrations are
  never edited once they have run somewhere.
- **What happens at 10,000+ words?** Still small for MySQL. The indexes on
  `words(status, tier)` and `daily_words` primary keys keep the daily
  lookups fast; the heavy work, importing, runs as a separate weekly job.
