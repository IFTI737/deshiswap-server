import { z } from 'zod';
import { paginationShape } from '../../utils/pagination';
import { objectId } from '../../utils/validation';

export const createReviewSchema = z.strictObject({
  orderId: objectId,
  rating: z.number().int().min(1, 'Choose a rating').max(5),
  comment: z.string().trim().min(5, 'Write at least 5 characters').max(500, 'Comment is too long'),
});

export const reviewsQuerySchema = z.object({
  ...paginationShape,
  search: z.string().trim().max(100).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;
export type ReviewsQuery = z.infer<typeof reviewsQuerySchema>;
