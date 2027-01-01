import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app.js';
import { migrateAllDown, migrateToLatest } from '../src/db/migrator.js';
import { seedSources } from '../src/db/seed.js';
import { SOURCES } from '../src/db/sources.js';
import type { Database } from '../src/db/types.js';
import { createTestDb } from './helpers.js';

let db: Kysely<Database>;
let app: ReturnType<typeof buildApp>;

beforeAll(async () => {
  db = createTestDb();
  await migrateAllDown(db);
  await migrateToLatest(db);
  await seedSources(db);
  await seedSources(db); // running the seed twice must not duplicate rows
  app = buildApp(db);
  await app.ready();
});

afterAll(async () => {
  await app?.close();
  await db?.destroy();
});

describe('GET /health', () => {
  it('reports the API and database as up', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok', database: 'ok' });
  });
});

describe('GET /api/credits', () => {
  it('lists every source once, with its license', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/credits' });
    expect(res.statusCode).toBe(200);
    const { sources } = res.json() as { sources: Array<{ name: string; license: string }> };
    expect(sources).toHaveLength(SOURCES.length);
    expect(sources.map((s) => s.name)).toContain('Wiktionary');
    for (const s of sources) expect(s.license.length).toBeGreaterThan(0);
  });
});
