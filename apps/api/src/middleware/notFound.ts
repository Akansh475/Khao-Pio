import type { Request, Response } from 'express';
import { sendError } from '../utils/apiResponse.js';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(
    req,
    res,
    {
      code: 'ROUTE_NOT_FOUND',
      message: `No endpoint found for ${req.method} ${req.originalUrl}`
    },
    404
  );
}
