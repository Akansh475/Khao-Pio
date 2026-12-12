import { Router } from 'express';
import type { HealthCheckData } from '@squadchoice/shared';
import { env } from '../config/env.js';
import { databaseClient } from '../db/client.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const healthRouter = Router();

healthRouter.get('/', async (req, res) => {
  const shouldProbeDb = req.query.probe === 'true';
  const dbStatus = await databaseClient.getStatus({ probe: shouldProbeDb });

  const data: HealthCheckData = {
    status: dbStatus.state === 'error' ? 'degraded' : 'ok',
    service: '@squadchoice/api',
    version: '0.1.0',
    environment: env.NODE_ENV,
    uptimeSeconds: Math.round(process.uptime()),
    database: dbStatus
  };

  sendSuccess(req, res, data, dbStatus.state === 'error' ? 503 : 200);
});
