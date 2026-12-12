import { databaseClient } from '../db/client.js';
import { AppError } from '../utils/apiResponse.js';
import { PostgresDataStore } from './postgres.store.js';
import type { DataStore } from './types.js';

export type { DataStore } from './types.js';

export function resolveDataStore(override?: DataStore | null): DataStore {
  if (override) {
    return override;
  }

  const pool = databaseClient.getPool();
  if (!pool) {
    throw new AppError(
      'PostgreSQL database is not configured. Set DATABASE_URL in .env and run `npm run db:migrate -w @squadchoice/api` to enable persistence.',
      503,
      'DATABASE_NOT_CONFIGURED'
    );
  }

  return new PostgresDataStore(pool);
}
