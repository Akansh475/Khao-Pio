import { createApp } from './app.js';
import { env } from './config/env.js';
import { databaseClient } from './db/client.js';
import { resolveDataStore } from './repositories/index.js';

const app = createApp();

const server = app.listen(env.PORT, env.HOST, () => {
  const dbConfigured = databaseClient.isConfigured() ? 'configured' : 'unconfigured';
  console.log(
    `[SquadChoice API] Listening on http://${env.HOST}:${env.PORT}${env.API_PREFIX} (env=${env.NODE_ENV}, db=${dbConfigured})`
  );
});

const expirationSweepTimer = databaseClient.isConfigured()
  ? setInterval(() => {
      void resolveDataStore()
        .materializeExpiredSessions()
        .catch((err: unknown) => {
          console.error(
            '[SquadChoice DB Sweep] Failed to materialize expired sessions:',
            err instanceof Error ? err.message : err
          );
        });
    }, 60_000)
  : null;
expirationSweepTimer?.unref();

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[SquadChoice API] Received ${signal}, shutting down gracefully...`);
  if (expirationSweepTimer) {
    clearInterval(expirationSweepTimer);
  }
  const forceTimer = setTimeout(() => {
    console.error('[SquadChoice API] Forced shutdown after timeout.');
    process.exit(1);
  }, 10_000);
  forceTimer.unref();

  server.closeIdleConnections?.();
  server.close(async () => {
    await databaseClient.close();
    clearTimeout(forceTimer);
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
