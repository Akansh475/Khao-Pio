import type { Request, Response } from 'express';
import type { ApiErrorDetail, ApiResponse } from '@squadchoice/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 500, code = 'INTERNAL_ERROR', details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function buildApiMeta(req: Request) {
  return {
    timestamp: new Date().toISOString(),
    requestId: req.requestId,
    apiVersion: 'v1'
  };
}

export function sendSuccess<T>(req: Request, res: Response, data: T, statusCode = 200): void {
  const payload: ApiResponse<T> = {
    success: true,
    data,
    error: null,
    meta: buildApiMeta(req)
  };
  res.status(statusCode).json(payload);
}

export function sendError(
  req: Request,
  res: Response,
  error: ApiErrorDetail,
  statusCode = 500
): void {
  const payload: ApiResponse<null> = {
    success: false,
    data: null,
    error,
    meta: buildApiMeta(req)
  };
  res.status(statusCode).json(payload);
}
