import { rateLimit } from 'express-rate-limit';
import { ERROR_CODES } from '../constants/errorCodes';
import { AppError } from '../utils/AppError';

const limiter = (limit: number, windowMinutes: number) =>
  rateLimit({
    limit,
    windowMs: windowMinutes * 60_000,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) =>
      next(new AppError(429, 'Too many requests. Please wait a moment and try again.', ERROR_CODES.RATE_LIMITED)),
  });

/**
 * Counts per function instance on Vercel, so it slows abuse down rather than stopping it fully.
 * The general limit is high because the Next.js server loads pages for many visitors from one address.
 */
export const apiLimiter = limiter(600, 1);
export const uploadLimiter = limiter(40, 10);
/** Each chat message uses the free AI quota, so one visitor cannot spend all of it. */
export const chatLimiter = limiter(20, 5);
export const checkoutLimiter = limiter(20, 10);
