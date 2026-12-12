import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError, sendError } from '../utils/apiResponse.js';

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
