import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/database.js';

const config = loadConfig();
const db = createDb(config.DATABASE_URL);
const app = buildApp(db);

app.addHook('onClose', async () => db.destroy());
await app.listen({ port: config.API_PORT, host: '0.0.0.0' });
console.log(`Riposte API on http://localhost:${config.API_PORT}`);
