import type { FastifyInstance } from 'fastify';

/** GET /api/credits: every data source and its license, for the Credits page. */
export async function creditsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/credits', async () => {
    const sources = await app.db
      .selectFrom('sources')
      .select(['name', 'url', 'license', 'license_url', 'attribution'])
      .orderBy('id')
      .execute();
    return { sources };
  });
}
