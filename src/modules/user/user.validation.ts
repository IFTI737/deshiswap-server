import { z } from 'zod';
import { SELLER_STATUSES } from '../../constants/roles';
import { paginationShape } from '../../utils/pagination';
import { imageUrlSchema, phoneSchema } from '../../utils/validation';
import { businessShape } from '../sellerApplication/sellerApplication.validation';

export const updateProfileSchema = z
  .strictObject({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60, 'Name is too long'),
    image: imageUrlSchema.nullable(),
    phone: phoneSchema.or(z.literal('')),
    address: z.string().trim().max(200, 'Address is too long'),
    ...businessShape,
  })
  .partial();

export const usersQuerySchema = z.object({
  ...paginationShape,
  search: z.string().trim().max(100).optional(),
  role: z.enum(['user', 'seller']).default('user'),
  sellerStatus: z.enum(SELLER_STATUSES).optional(),
  banned: z.enum(['true', 'false']).optional(),
});

export const banSchema = z.strictObject({ isBanned: z.boolean() });

/** Suspend an approved seller, allow a suspended one back, or promote a buyer. */
export const sellerStatusSchema = z.strictObject({ sellerStatus: z.enum(['approved', 'suspended']) });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UsersQuery = z.infer<typeof usersQuerySchema>;
