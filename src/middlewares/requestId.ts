import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

const SAFE_REQUEST_ID_REGEX = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Assigns or preserves an X-Request-Id header for request correlation across logs and errors.
 */
export const requestIdMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  const incomingHeader = req.header('x-request-id');
  const requestId =
    incomingHeader && SAFE_REQUEST_ID_REGEX.test(incomingHeader)
      ? incomingHeader
      : `req_${crypto.randomUUID().replace(/-/g, '')}`;

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
};
