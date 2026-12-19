import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(__dirname, '../../../../.env');
const localEnvPath = path.resolve(__dirname, '../../.env');

if (process.env.NODE_ENV !== 'test') {
  if (fs.existsSync(rootEnvPath)) {
    dotenv.config({ path: rootEnvPath });
  } else if (fs.existsSync(localEnvPath)) {
    dotenv.config({ path: localEnvPath });
  } else {
    dotenv.config();
  }
}

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .transform((value) => {
    if (typeof value === 'boolean') return value;
    return value.trim().toLowerCase() === 'true';
  });

const httpUrlSchema = z
  .string()
  .refine(
    (value) => value.trim() === '' || /^https?:\/\/.+/i.test(value.trim()),
    'Must be a valid http:// or https:// URL.'
  );

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    HOST: z.string().min(1).default('0.0.0.0'),
    API_PREFIX: z
      .string()
      .min(1)
      .default('/api/v1')
      .transform((val) => (val.startsWith('/') ? val : `/${val}`)),
    CORS_ORIGIN: z.string().default('http://localhost:5173'),
    TRUST_PROXY: z.string().default('false'),
    LOG_LEVEL: z.string().default('dev'),
    JWT_SECRET: z
      .string()
      .min(16)
      .default('squadchoice-dev-secret-change-in-production-32chars'),
    JWT_EXPIRES_IN: z.string().min(1).default('7d'),
    SESSION_COOKIE_NAME: z.string().min(1).default('squadchoice_session'),
    DATABASE_URL: z.string().optional().default(''),
    DB_POOL_MIN: z.coerce.number().int().min(0).max(100).default(2),
    DB_POOL_MAX: z.coerce.number().int().min(2).max(100).default(10),
    DB_SSL: booleanFromEnv.default(false),
    DB_SSL_REJECT_UNAUTHORIZED: booleanFromEnv.default(true),
    DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).max(60000).default(5000),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(900000),
    RATE_LIMIT_AUTH_MAX: z.coerce.number().int().min(1).max(10000).default(25),
    RATE_LIMIT_AI_MAX: z.coerce.number().int().min(1).max(10000).default(30),
    AI_PROVIDER: z.string().default('openai-compatible'),
    AI_API_KEY: z.string().optional().default(''),
    AI_MODEL: z.string().default('gpt-4o-mini'),
    AI_BASE_URL: httpUrlSchema.default('https://api.openai.com/v1'),
    AI_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(8000),
    RESTAURANT_PROVIDER: z.enum(['demo', 'external-rest']).default('demo'),
    RESTAURANT_API_KEY: z.string().optional().default(''),
    RESTAURANT_API_BASE_URL: httpUrlSchema.optional().default(''),
    RESTAURANT_API_TIMEOUT_MS: z.coerce.number().int().min(500).max(30000).default(6000),
    PAYMENT_PROVIDER: z.enum(['demo']).default('demo')
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (
        data.JWT_SECRET === 'squadchoice-dev-secret-change-in-production-32chars' ||
        data.JWT_SECRET.trim().length < 32
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'Production requires a custom JWT_SECRET of at least 32 characters.'
        });
      }

      if (data.DATABASE_URL.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'Production requires DATABASE_URL to be configured.'
        });
      }

      const corsOrigins = data.CORS_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean);
      if (corsOrigins.length === 0 || corsOrigins.includes('*')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CORS_ORIGIN'],
          message:
            'Production requires explicit CORS_ORIGIN values (wildcard "*" and empty values are disallowed with credentials).'
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }
  return parsed.data;
}

export const env: AppEnv = parseEnv();
