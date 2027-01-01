import { Kysely, MysqlDialect } from 'kysely';
import { createPool } from 'mysql2';
import type { Database } from './types.js';

/**
 * Creates a typed Kysely client over a mysql2 connection pool.
 * Kysely builds SQL from TypeScript, so a typo in a table or column name
 * is a compile error rather than a runtime one.
 */
export function createDb(url: string): Kysely<Database> {
  const host = new URL(url).hostname;
  const isLocal = host === '127.0.0.1' || host === 'localhost';
  const pool = createPool({
    uri: url,
    // MySQL 8's default login method needs the server's public key on a
    // non-TLS connection. Fetching it is only safe when nothing sits between
    // us and the server, so allow it for a database on this machine only.
    // A remote database must use TLS instead.
    allowPublicKeyRetrieval: isLocal,
    connectionLimit: 10,
    // Return DATE columns as 'YYYY-MM-DD' strings, not JS Dates, so a
    // daily word never shifts by a day because of the server's time zone.
    dateStrings: ['DATE'],
  });
  return new Kysely<Database>({ dialect: new MysqlDialect({ pool }) });
}
