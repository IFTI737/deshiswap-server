import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ERROR_CODES } from '../constants/errorCodes';
import { AppError, ErrorDetail } from '../utils/AppError';

export type ValidationResult<T = unknown> =
  | { success: true; data: T }
  | { success: false; details: ErrorDetail[] };

export type InputValidator<T = unknown> = (
  input: unknown
) => ValidationResult<T> | Promise<ValidationResult<T>>;

export interface RequestValidators {
  params?: InputValidator;
  query?: InputValidator;
  body?: InputValidator;
}

/**
 * Validates req.params, req.query, and req.body using typed validator functions and stores parsed data on req.validated.
 */
export const validateRequest = (validators: RequestValidators): RequestHandler => {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const details: ErrorDetail[] = [];
    const validated: NonNullable<Request['validated']> = {};

    const parts: Array<keyof RequestValidators> = ['params', 'query', 'body'];

    for (const part of parts) {
      const validator = validators[part];
      if (!validator) {
        continue;
      }

      const result = await validator(req[part]);
      if (!result.success) {
        for (const issue of result.details) {
          details.push({ field: issue.field, message: issue.message });
        }
      } else {
        validated[part] = result.data;
      }
    }

    if (details.length > 0) {
      // The first problem is the message, so a toast can show something useful.
      next(new AppError(400, details[0].message, ERROR_CODES.VALIDATION_ERROR, details));
      return;
    }

    req.validated = validated;
    next();
  };
};
