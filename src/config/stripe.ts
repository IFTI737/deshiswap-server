import Stripe from 'stripe';
import { ERROR_CODES } from '../constants/errorCodes';
import { AppError } from '../utils/AppError';
import env from './env';

let client: Stripe | null = null;

/** Created on first use, so the rest of the API still works when the key is missing. */
export const getStripe = (): Stripe => {
  if (!env.STRIPE_SECRET_KEY) {
    throw new AppError(503, 'Online payment is not set up yet', ERROR_CODES.SERVICE_UNAVAILABLE);
  }
  client ??= new Stripe(env.STRIPE_SECRET_KEY);
  return client;
};
