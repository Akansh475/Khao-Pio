import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { databaseClient } from './client.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, 'migrations');

export async function runMigrations(): Promise<string[]> {
  const pool = databaseClient.getPool();
  if (!pool) {
    throw new Error(
      'DATABASE_URL is not configured. Copy .env.example to .env, set DATABASE_URL to your PostgreSQL connection string, and re-run `npm run db:migrate`.'
    );
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);

  const files = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));

  const appliedResult = await pool.query<{ filename: string }>(
    'SELECT filename FROM schema_migrations'
  );
  const applied = new Set(appliedResult.rows.map((row) => row.filename));
  const newlyApplied: string[] = [];

  for (const filename of files) {
    if (applied.has(filename)) {
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, filename), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
      await client.query('COMMIT');
      newlyApplied.push(filename);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  return newlyApplied;
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runMigrations()
    .then(async (applied) => {
      if (applied.length === 0) {
        console.log('[SquadChoice DB] All migrations are already applied.');
      } else {
        console.log(`[SquadChoice DB] Applied migrations: ${applied.join(', ')}`);
      }
      await databaseClient.close();
      process.exit(0);
    })
    .catch(async (error: unknown) => {
      console.error(
        '[SquadChoice DB] Migration failed:',
        error instanceof Error ? error.message : error
      );
      await databaseClient.close();
      process.exit(1);
    });
}
