# Riposte

A phone-first vocabulary site: one advanced word a day for everyone, five
games to practise it, and rarity scoring. Built with Vue, TypeScript,
Node.js (Fastify) and MySQL.

This is stage 1 of 10: the project skeleton and the full database.

## Run it

```bash
cp .env.example .env
docker compose up -d        # MySQL 8.4 on port 3306 (or use your own MySQL 8)
npm install
npm run migrate             # creates all 22 tables
npm run seed                # adds the data sources and their licenses
npm run dev:api             # API on http://localhost:3000
npm run dev:web             # site on http://localhost:5173
npm test                    # 18 tests: rules, database, API, web
```

## Layout

| Folder | What it holds |
|---|---|
| `apps/api` | Fastify API, database client, migrations, seed |
| `apps/web` | Vue 3 site (Vite) |
| `packages/shared` | Rules both sides use, like tiers and rarity points |
| `docs` | Plain-English walkthroughs of each stage |

## Word data and credits

Every definition, origin, pronunciation and example comes from an open
source and keeps a link to it. Nothing is written by hand; a missing fact is
flagged in `word_issues`. Sources and licenses are in
`apps/api/src/db/sources.ts` and on the site's Credits list. The word data
shown on the site is shared under CC BY-SA 4.0, as Wiktionary's license
requires.

## Stage 2: word import

See `docs/stage-2.md`. The extractor lives in `pipeline/`; the loader and
scheduler in `apps/api/src/import/`.

## Credits

Word data licenses and credits are in `CREDITS.md`.
