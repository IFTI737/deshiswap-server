import { z } from 'zod';
import { paginationShape } from '../../utils/pagination';

export const businessShape = {
  businessName: z.string().trim().min(2, 'Business name must be at least 2 characters').max(80, 'Business name is too long'),
  businessDescription: z
    .string()
    .trim()
    .min(20, 'Tell us about your business in at least 20 characters')
    .max(500, 'Description is too long'),
};

export const applySchema = z.object(businessShape);

export const applicationsQuerySchema = z.object({
  ...paginationShape,
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
});

export const reviewApplicationSchema = z
  .strictObject({ status: z.enum(['approved', 'rejected']), reason: z.string().trim().max(300).optional() })
  .refine((value) => value.status === 'approved' || (value.reason?.length ?? 0) >= 5, {
    message: 'Tell the applicant why it was rejected',
    path: ['reason'],
  });

export type ApplyInput = z.infer<typeof applySchema>;
export type ApplicationsQuery = z.infer<typeof applicationsQuerySchema>;
export type ReviewApplicationInput = z.infer<typeof reviewApplicationSchema>;
