import Fastify, { type FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import type { Database } from './db/types.js';
import { creditsRoutes } from './routes/credits.js';
import { healthRoutes } from './routes/health.js';

/**
 * Builds the HTTP app without starting it. Tests call buildApp() with a
 * test database and send requests with app.inject(), so no port is opened.
 */
export function buildApp(db: Kysely<Database>): FastifyInstance {
  const app = Fastify({ logger: false });
  app.decorate('db', db);
  app.register(healthRoutes);
  app.register(creditsRoutes, { prefix: '/api' });
  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    db: Kysely<Database>;
  }
}
