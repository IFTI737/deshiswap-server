import { NextFunction, Request, Response } from 'express';
import env from '../config/env';
import { ERROR_CODES } from '../constants/errorCodes';
import { User } from '../modules/user/user.model';
import { AppError } from '../utils/AppError';

type JoseModule = typeof import('jose', { with: { 'resolution-mode': 'import' } });

let joseModule: Promise<JoseModule> | null = null;
let jwks: ReturnType<JoseModule['createRemoteJWKSet']> | null = null;

/** Returns the user id inside the token, or throws when the signature, issuer or expiry is wrong. */
const verifyToken = async (token: string): Promise<string> => {
  joseModule ??= import('jose');
  const { createRemoteJWKSet, jwtVerify } = await joseModule;
  jwks ??= createRemoteJWKSet(new URL(`${env.BETTER_AUTH_URL}/api/auth/jwks`));

  const { payload } = await jwtVerify(token, jwks, {
    issuer: env.BETTER_AUTH_URL,
    audience: env.BETTER_AUTH_URL,
  });

  if (!payload.sub) {
    throw new Error('Token has no subject');
  }
  return payload.sub;
};

/**
 * Checks the Better Auth JWT, then loads the user from MongoDB. The role and ban status
 * always come from the database, so an old token can never keep old permissions.
 */
export const authenticate = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  const [scheme, token] = (req.header('authorization') ?? '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'Please sign in to continue', ERROR_CODES.AUTH_UNAUTHORIZED);
  }

  let userId: string;
  try {
    userId = await verifyToken(token);
  } catch (error) {
    console.error(`[${req.requestId}] Token rejected:`, error instanceof Error ? error.message : error);
    throw new AppError(401, 'Your session has expired. Please sign in again.', ERROR_CODES.AUTH_UNAUTHORIZED);
  }

  const user = await User.findById(userId).select('name email role sellerStatus isBanned').lean();
  if (!user) {
    throw new AppError(401, 'Account not found', ERROR_CODES.AUTH_UNAUTHORIZED);
  }
  if (user.isBanned) {
    throw new AppError(403, 'Your account has been banned. Please contact support.', ERROR_CODES.AUTH_ACCOUNT_BANNED);
  }

  req.user = {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    sellerStatus: user.sellerStatus ?? null,
  };
  next();
};
