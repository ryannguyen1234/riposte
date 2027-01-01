# Stage 2: importing the words

Stage 2 turns a 3.4 GB Wiktionary export into 1,000 checked words in MySQL,
plus a 60-day schedule of daily words and puzzles.

## The pipeline, in two steps

1. **Extract (Python, `pipeline/extract.py`).** Streams the kaikki.org
   Wiktextract export one JSON line at a time, so memory stays flat however
   big the file is. For each English noun, verb, adjective or adverb it
   keeps only plain lowercase words of 4 to 20 letters and drops senses that
   are misspellings, abbreviations, obsolete, slang, fictional or only point
   at another word. It looks up each word's frequency with `wordfreq` and
   drops anything common (Zipf 3.5 or higher). Any word with an offensive
   sense, or on the LDNOOBW list, is dropped entirely, not just that sense.
   What it cannot find is written to a `missing` list, never guessed.
   Result: 63,267 candidates from 1.5 million entries.

2. **Load (TypeScript, `apps/api/src/import/`).**
   - `select.ts` holds the rules as pure functions: which words are ready
     to be a word of the day, the first batch's tier mix (400 Educated,
     350 Advanced, 250 Obscure), and the automated checks a word must pass.
   - `load.ts` inserts each word and everything about it in one
     transaction, so a word is either fully imported or not at all. Every
     definition, etymology, pronunciation, example and translation row
     points at Wiktionary in `sources`. Each missing field becomes an open
     `word_issues` row. The run itself is logged in `import_runs` with the
     dump date and the file's SHA-256, so any word can be traced to the
     exact file it came from.
   - `schedule.ts` plans the daily word and puzzle as rows in
     `daily_words` and `daily_puzzles`. Because the day is the primary key,
     everyone sees the same word, and the archive is a plain query.

## Design choices worth talking about

- **Why Python for extraction and TypeScript for loading?** `wordfreq` is a
  Python library, and the heavy filtering is a one-off batch job. The
  loader shares types and database code with the API, so it lives there.
- **Why a transaction per word rather than one for the batch?** One bad
  word shouldn't throw away 999 good ones, and a rerun skips words already
  in the table, so the import is safe to run again.
- **Why flag instead of fill?** The spec says not to invent definitions,
  origins or pronunciations. An open issue is visible in the database and
  can be fixed later from another licensed source.
- **Why a seeded shuffle?** The schedule is random-looking but
  reproducible: the same database always gives the same 60 days, which
  makes tests and debugging straightforward.
- **Audio.** Wiktionary links recordings on Wikimedia Commons, and each file
  has its own license. Commons couldn't be reached from my workspace, so no
  recording is stored yet; each word has an audio issue, and the app will
  use the phone's spoken voice until licenses are confirmed.

## Numbers from the first run

- 1,000 words added, none rejected by the checks.
- 3,600+ senses, 1,000 etymologies, 1,000 pronunciation rows, ~3,000
  examples, ~45,000 translations in ~590 languages, 279 synonym links.
- Open issues: audio 1,000, phonetic respelling 571, syllables 149,
  translations 27, examples 23.
- Only 257 of the 63,267 candidates have every field the daily word needs,
  so stage 2b needs a second source for respellings and syllables.

## Run it

```
npm run db:reset -w @riposte/api
npm run import -w @riposte/api -- /path/to/candidates.jsonl --sha256 <hash> --version 2026-10-01
npm test
```
