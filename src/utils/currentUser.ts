import { Request } from 'express';
import { ERROR_CODES } from '../constants/errorCodes';
import { AuthenticatedUser } from '../types/express';
import { AppError } from './AppError';

/** The signed-in user on a route protected by authenticate. */
export const currentUser = (req: Request): AuthenticatedUser => {
  if (!req.user) {
    throw new AppError(401, 'Please sign in to continue', ERROR_CODES.AUTH_UNAUTHORIZED);
  }
  return req.user;
};

/** Data that validateRequest already checked. */
export const validBody = <T>(req: Request): T => req.validated?.body as T;
export const validQuery = <T>(req: Request): T => req.validated?.query as T;
export const paramId = (req: Request): string => (req.validated?.params as { id: string }).id;
