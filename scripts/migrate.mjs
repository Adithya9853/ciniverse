import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const host = process.env.SQL_HOST;

if (!connectionString && !host) {
  console.info('[database] No database connection configured; skipping schema migration.');
  process.exit(0);
}

const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: connectionString.includes('sslmode=disable') ? false : { rejectUnauthorized: false },
      connectionTimeoutMillis: 15000,
      max: 1,
    })
  : new Pool({
      host,
      user: process.env.SQL_ADMIN_USER || process.env.SQL_USER,
      password: process.env.SQL_ADMIN_PASSWORD || process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      connectionTimeoutMillis: 15000,
      max: 1,
    });

try {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(741923601)');
    const migration = await readFile(
      fileURLToPath(new URL('../src/db/migrations/0001_initial.sql', import.meta.url)),
      'utf8',
    );
    await client.query(migration);
    await client.query('COMMIT');
    console.info('[database] Initial schema is ready.');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
} catch (error) {
  console.error('[database] Schema migration failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
