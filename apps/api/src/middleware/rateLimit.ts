import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/apiResponse.js';

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  enabled?: boolean;
  maxEntries?: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, BucketEntry>();
  const maxEntries = options.maxEntries ?? 10_000;

  return function rateLimitMiddleware(req: Request, res: Response, next: NextFunction): void {
    if (options.enabled === false) {
      next();
      return;
    }

    const now = Date.now();
    if (buckets.size >= maxEntries) {
      for (const [key, entry] of buckets.entries()) {
        if (entry.resetAt <= now) {
          buckets.delete(key);
        }
      }
      if (buckets.size >= maxEntries) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey) buckets.delete(oldestKey);
      }
    }

    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const userScope = req.authUser?.userId ? `u:${req.authUser.userId}` : `ip:${clientIp}`;
    const key = `${options.keyPrefix}:${userScope}`;

    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + options.windowMs;
      buckets.set(key, { count: 1, resetAt });
      res.setHeader('RateLimit-Limit', String(options.max));
      res.setHeader('RateLimit-Remaining', String(Math.max(0, options.max - 1)));
      res.setHeader('RateLimit-Reset', String(Math.ceil(resetAt / 1000)));
      next();
      return;
    }

    existing.count += 1;
    const remaining = Math.max(0, options.max - existing.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(options.max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(Math.ceil(existing.resetAt / 1000)));

    if (existing.count > options.max) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      next(
        new AppError(
          'Too many requests. Please wait before trying again.',
          429,
          'RATE_LIMIT_EXCEEDED',
          { retryAfterSeconds }
        )
      );
      return;
    }

    next();
  };
}
