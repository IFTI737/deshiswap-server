import { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import env from '../config/env';
import { ErrorCode, ERROR_CODES } from '../constants/errorCodes';
import { AppError, ErrorDetail } from '../utils/AppError';

interface MongoDuplicateKeyError {
  code?: number;
  keyValue?: Record<string, unknown>;
  keyPattern?: Record<string, unknown>;
}

interface NormalizedError {
  statusCode: number;
  code: ErrorCode;
  message: string;
  details?: ErrorDetail[];
}

const isJsonSyntaxError = (err: unknown): err is SyntaxError & { status: number } => {
  return (
    err instanceof SyntaxError &&
    'status' in err &&
    (err as { status?: unknown }).status === 400 &&
    'body' in err
  );
};

const extractDuplicateKeyError = (err: unknown): MongoDuplicateKeyError | null => {
  if (typeof err !== 'object' || err === null) {
    return null;
  }

  const direct = err as MongoDuplicateKeyError & { cause?: unknown };
  if (direct.code === 11000) {
    return direct;
  }

  if (typeof direct.cause === 'object' && direct.cause !== null) {
    const nested = direct.cause as MongoDuplicateKeyError;
    if (nested.code === 11000) {
      return nested;
    }
  }

  return null;
};

const normalizeError = (err: unknown): NormalizedError => {
  if (err instanceof AppError) {
    return {
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      details: err.details,
    };
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const details: ErrorDetail[] = Object.values(err.errors).map((fieldError) => ({
      field: fieldError.path,
      message: fieldError.message,
    }));
    return {
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Validation failed',
      details,
    };
  }

  if (err instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Invalid identifier format',
      details: [{ field: err.path, message: 'Invalid identifier format' }],
    };
  }

  const duplicateErr = extractDuplicateKeyError(err);
  if (duplicateErr) {
    const keys = Object.keys(duplicateErr.keyValue ?? duplicateErr.keyPattern ?? {});
    const field = keys[0] ?? 'resource';
    return {
      statusCode: 409,
      code: ERROR_CODES.DUPLICATE_RESOURCE,
      message: `Duplicate value for ${field}`,
      details: [{ field, message: `${field} already exists` }],
    };
  }

  if (isJsonSyntaxError(err)) {
    return {
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
      message: 'Invalid JSON request body',
    };
  }

  const fallbackMessage =
    env.NODE_ENV !== 'production' && err instanceof Error
      ? err.message
      : 'Internal server error';

  return {
    statusCode: 500,
    code: ERROR_CODES.INTERNAL_ERROR,
    message: fallbackMessage,
  };
};

/**
 * Centralized Express error handler formatting all errors into the standard API envelope.
 */
export const globalErrorHandler: ErrorRequestHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const normalized = normalizeError(err);
  const requestId = req.requestId ?? 'unknown';

  if (normalized.statusCode >= 500) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    console.error(`[${requestId}] Unhandled error:`, errorMessage);
    if (env.NODE_ENV !== 'production' && err instanceof Error && err.stack) {
      console.error(err.stack);
    }
  }

  res.status(normalized.statusCode).json({
    success: false,
    message: normalized.message,
    error: {
      code: normalized.code,
      requestId,
      ...(normalized.details && normalized.details.length > 0
        ? { details: normalized.details }
        : {}),
    },
  });
};

export default globalErrorHandler;
