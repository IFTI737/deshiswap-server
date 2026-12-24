import { z } from 'zod';
import { paginationShape } from '../../utils/pagination';
import { objectId, phoneSchema } from '../../utils/validation';
import { ORDER_STATUSES, PAYMENT_STATUSES } from './order.model';

export const createOrderSchema = z.strictObject({
  listingId: objectId,
  shippingAddress: z.strictObject({
    name: z.string().trim().min(2, 'Enter the receiver name').max(80),
    phone: phoneSchema,
    address: z.string().trim().min(5, 'Enter the full address').max(200),
    city: z.string().trim().min(2, 'Enter the city').max(60),
    note: z.string().trim().max(200).default(''),
  }),
});

export const updateOrderStatusSchema = z.strictObject({ status: z.enum(['shipped', 'delivered', 'cancelled']) });

export const refundRequestSchema = z.strictObject({
  reason: z.string().trim().min(10, 'Explain the problem in at least 10 characters').max(500),
});

export const refundDecisionSchema = z.strictObject({ status: z.enum(['approved', 'rejected']) });

const listShape = {
  ...paginationShape,
  status: z.enum(ORDER_STATUSES).optional(),
};

export const myOrdersQuerySchema = z.object({ ...listShape, as: z.enum(['buyer', 'seller']).default('buyer') });

export const adminOrdersQuerySchema = z.object({
  ...listShape,
  search: z.string().trim().max(100).optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional(),
  refund: z.literal('requested').optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type OrderStatusInput = z.infer<typeof updateOrderStatusSchema>['status'];
export type MyOrdersQuery = z.infer<typeof myOrdersQuerySchema>;
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;
