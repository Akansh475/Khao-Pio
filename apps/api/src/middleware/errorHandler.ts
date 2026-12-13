import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError, sendError } from '../utils/apiResponse.js';

const DB_UNAVAILABLE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'EAI_AGAIN',
  '57P01',
  '57P02',
  '57P03',
  '08000',
  '08001',
  '08003',
  '08004',
  '08006'
]);

export function isDatabaseUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }

  const candidate = err as {
    code?: unknown;
    message?: unknown;
    cause?: unknown;
    errors?: unknown;
  };

  if (typeof candidate.code === 'string' && DB_UNAVAILABLE_CODES.has(candidate.code)) {
    return true;
  }

  if (
    typeof candidate.message === 'string' &&
    /Connection terminated unexpectedly|timeout exceeded when trying to connect|ECONNREFUSED|ENOTFOUND/i.test(
      candidate.message
    )
  ) {
    return true;
  }

  if (Array.isArray(candidate.errors)) {
    for (const inner of candidate.errors) {
      if (isDatabaseUnavailableError(inner)) {
        return true;
      }
    }
  }

  if (candidate.cause && isDatabaseUnavailableError(candidate.cause)) {
    return true;
  }

  return false;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(
      req,
      res,
      {
        code: err.code,
        message: err.message,
        details: err.details
      },
      err.statusCode
    );
    return;
  }

  if (isDatabaseUnavailableError(err)) {
    if (env.NODE_ENV !== 'test') {
      console.error('[SquadChoice DB Unavailable]', (err as { code?: string }).code ?? 'CONNECTION_ERROR');
    }
    sendError(
      req,
      res,
      {
        code: 'DATABASE_UNAVAILABLE',
        message:
          'PostgreSQL database is configured but currently unreachable. Ensure PostgreSQL is running and try again.'
      },
      503
    );
    return;
  }

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred.'
      : err instanceof Error
        ? err.message
        : 'Unknown server error';

  if (env.NODE_ENV !== 'test') {
    console.error('[SquadChoice API Error]', err);
  }

  sendError(
    req,
    res,
    {
      code: 'INTERNAL_SERVER_ERROR',
      message
    },
    500
  );
}
