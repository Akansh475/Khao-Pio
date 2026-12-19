import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFoundHandler } from './middleware/notFound.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import type { PaymentProvider } from './providers/paymentProvider.js';
import type { RestaurantProvider } from './providers/restaurantProvider.js';
import type { DataStore } from './repositories/index.js';
import { createApiV1Router } from './routes/index.js';
import type { AiProviderService } from './services/aiProvider.service.js';

export interface CreateAppOptions {
  dataStore?: DataStore | null;
  aiProvider?: AiProviderService;
  restaurantProvider?: RestaurantProvider;
  paymentProvider?: PaymentProvider;
  enableRateLimit?: boolean;
  rateLimitMaxAuth?: number;
  rateLimitMaxAi?: number;
  rateLimitWindowMs?: number;
}

function resolveTrustProxy(raw: string): boolean | number | string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed === 'true') return true;
  if (trimmed === 'false' || trimmed === '') return false;
  const asNum = Number(trimmed);
  if (Number.isInteger(asNum) && asNum >= 0) return asNum;
  return raw.trim();
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();

  app.set('trust proxy', resolveTrustProxy(env.TRUST_PROXY));

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== '*');

  app.use(requestIdMiddleware);
  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : false,
      credentials: true
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (env.NODE_ENV !== 'test') {
    app.use(morgan(env.LOG_LEVEL));
  }

  app.use(
    env.API_PREFIX,
    createApiV1Router({
      dataStore: options.dataStore,
      aiProvider: options.aiProvider,
      restaurantProvider: options.restaurantProvider,
      paymentProvider: options.paymentProvider,
      enableRateLimit: options.enableRateLimit,
      rateLimitMaxAuth: options.rateLimitMaxAuth,
      rateLimitMaxAi: options.rateLimitMaxAi,
      rateLimitWindowMs: options.rateLimitWindowMs
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
