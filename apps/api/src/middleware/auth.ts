import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import type { DataStore } from '../repositories/index.js';
import { AppError } from '../utils/apiResponse.js';
import { verifySessionToken } from '../utils/jwt.js';

declare global {
  namespace Express {
    interface Request {
      authUser?: {
        userId: string;
        email: string;
      };
    }
  }
}

export function createRequireAuth(getStore: () => DataStore) {
  return async function requireAuth(
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> {
    try {
      const cookieToken = req.cookies?.[env.SESSION_COOKIE_NAME] as string | undefined;
      const authHeader = req.header('authorization');
      const bearerToken =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.slice('Bearer '.length).trim()
          : undefined;

      const token = cookieToken || bearerToken;
      if (!token) {
        throw new AppError(
          'Authentication required. Please sign in to continue.',
          401,
          'UNAUTHORIZED'
        );
      }

      let payload: { sub: string; email: string };
      try {
        payload = verifySessionToken(token);
      } catch {
        throw new AppError(
          'Your session has expired or is invalid. Please sign in again.',
          401,
          'INVALID_SESSION'
        );
      }

      const store = getStore();
      const user = await store.findUserById(payload.sub);
      if (!user) {
        throw new AppError(
          'Your session is no longer valid. Please sign in again.',
          401,
          'UNAUTHORIZED'
        );
      }

      req.authUser = {
        userId: user.id,
        email: user.email
      };
      next();
    } catch (error) {
      next(error);
    }
  };
}
