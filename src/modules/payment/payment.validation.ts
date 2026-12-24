import { z } from 'zod';
import { paginationShape } from '../../utils/pagination';
import { objectId } from '../../utils/validation';
import { PAYMENT_RECORD_STATUSES } from './payment.model';

export const createCheckoutSchema = z.strictObject({ orderId: objectId });

export const callbackQuerySchema = z.object({ session_id: z.string().regex(/^cs_[A-Za-z0-9_]{10,200}$/, 'Invalid session') });

export const paymentsQuerySchema = z.object({
  ...paginationShape,
  search: z.string().trim().max(100).optional(),
  status: z.enum(PAYMENT_RECORD_STATUSES).optional(),
  as: z.enum(['buyer', 'seller']).default('buyer'),
});

export type PaymentsQuery = z.infer<typeof paymentsQuerySchema>;
