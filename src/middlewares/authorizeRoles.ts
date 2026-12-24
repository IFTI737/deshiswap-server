import { NextFunction, Request, RequestHandler, Response } from 'express';
import { ERROR_CODES } from '../constants/errorCodes';
import { USER_ROLES, UserRole } from '../constants/roles';
import { AppError } from '../utils/AppError';

/** Allows only the listed roles. Use it after authenticate. */
export const authorizeRoles = (...allowedRoles: UserRole[]): RequestHandler => {
  return (req, _res, next) => {
    if (!req.user) {
      throw new AppError(401, 'Please sign in to continue', ERROR_CODES.AUTH_UNAUTHORIZED);
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, 'You do not have permission to do this', ERROR_CODES.FORBIDDEN);
    }
    next();
  };
};

/** Seller-only APIs: pending, rejected and suspended sellers are stopped here. */
export const requireApprovedSeller = (req: Request, _res: Response, next: NextFunction): void => {
  if (req.user?.role !== USER_ROLES.SELLER) {
    throw new AppError(403, 'Only sellers can do this', ERROR_CODES.FORBIDDEN);
  }
  if (req.user.sellerStatus !== 'approved') {
    throw new AppError(403, 'Your seller account is not approved yet', ERROR_CODES.SELLER_NOT_APPROVED);
  }
  next();
};
