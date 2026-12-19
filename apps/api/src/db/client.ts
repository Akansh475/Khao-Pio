import pg from 'pg';
import type { DatabaseStatus } from '@squadchoice/shared';
import {
  buildUnconfiguredDatabaseStatus,
  getDatabaseConfig,
  type DatabaseConfig
} from '../config/database.js';

const { Pool } = pg;

export class DatabaseClient {
  private pool: pg.Pool | null = null;
  private readonly config: DatabaseConfig;

  constructor(config: DatabaseConfig = getDatabaseConfig()) {
    this.config = config;
  }

  public isConfigured(): boolean {
    return this.config.configured;
  }

  public getPool(): pg.Pool | null {
    if (!this.config.configured) {
      return null;
    }

    if (!this.pool) {
      this.pool = new Pool({
        connectionString: this.config.connectionString,
        min: this.config.poolMin,
        max: this.config.poolMax,
        connectionTimeoutMillis: this.config.connectionTimeoutMs,
        ssl: this.config.ssl
          ? { rejectUnauthorized: this.config.sslRejectUnauthorized }
          : undefined
      });
      this.pool.on('error', (err) => {
        const code = (err as { code?: string }).code;
        const safeMessage = err.message.replace(/postgres(?:ql)?:\/\/\S+/gi, '[redacted-uri]');
        console.error(
          `[SquadChoice DB] Unexpected idle PostgreSQL client error${code ? ` (${code})` : ''}: ${safeMessage}`
        );
      });
    }

    return this.pool;
  }

  public async getStatus(options: { probe?: boolean } = {}): Promise<DatabaseStatus> {
    if (!this.config.configured) {
      return buildUnconfiguredDatabaseStatus(this.config);
    }

    if (!options.probe) {
      return {
        provider: this.config.provider,
        state: 'configured',
        configured: true,
        poolMin: this.config.poolMin,
        poolMax: this.config.poolMax,
        ssl: this.config.ssl,
        message: 'PostgreSQL pool is configured.'
      };
    }

    try {
      const pool = this.getPool();
      if (!pool) {
        return buildUnconfiguredDatabaseStatus(this.config);
      }

      await pool.query('SELECT 1');
      return {
        provider: this.config.provider,
        state: 'connected',
        configured: true,
        poolMin: this.config.poolMin,
        poolMax: this.config.poolMax,
        ssl: this.config.ssl,
        message: 'PostgreSQL connection verified.'
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown database error';
      return {
        provider: this.config.provider,
        state: 'error',
        configured: true,
        poolMin: this.config.poolMin,
        poolMax: this.config.poolMax,
        ssl: this.config.ssl,
        message: `PostgreSQL connection failed: ${reason}`
      };
    }
  }

  public async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }
}

export const databaseClient = new DatabaseClient();
