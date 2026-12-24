import { NextFunction, Request, Response } from 'express';
import { ERROR_CODES } from '../constants/errorCodes';
import { AppError } from '../utils/AppError';

/**
 * Handles unmatched routes with a standardized 404 Not Found error.
 */
export const notFoundHandler = (req: Request, _res: Response, next: NextFunction): void => {
  next(
    new AppError(
      404,
      `Route not found: ${req.method} ${req.originalUrl}`,
      ERROR_CODES.NOT_FOUND
    )
  );
};
