import type { DatabaseStatus } from '@squadchoice/shared';
import { env, type AppEnv } from './env.js';

export interface DatabaseConfig {
  provider: 'postgresql';
  connectionString: string;
  configured: boolean;
  poolMin: number;
  poolMax: number;
  ssl: boolean;
  sslRejectUnauthorized: boolean;
  connectionTimeoutMs: number;
}

export function getDatabaseConfig(sourceEnv: AppEnv = env): DatabaseConfig {
  const connectionString = sourceEnv.DATABASE_URL.trim();

  return {
    provider: 'postgresql',
    connectionString,
    configured: connectionString.length > 0,
    poolMin: sourceEnv.DB_POOL_MIN,
    poolMax: sourceEnv.DB_POOL_MAX,
    ssl: sourceEnv.DB_SSL,
    sslRejectUnauthorized: sourceEnv.DB_SSL_REJECT_UNAUTHORIZED,
    connectionTimeoutMs: sourceEnv.DB_CONNECTION_TIMEOUT_MS
  };
}

export function buildUnconfiguredDatabaseStatus(config: DatabaseConfig): DatabaseStatus {
  return {
    provider: config.provider,
    state: 'unconfigured',
    configured: false,
    poolMin: config.poolMin,
    poolMax: config.poolMax,
    ssl: config.ssl,
    message:
      'PostgreSQL configuration ready. Set DATABASE_URL in .env when enabling database persistence.'
  };
}
