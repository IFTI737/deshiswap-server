import { z } from 'zod';
import { paginationShape } from '../../utils/pagination';
import { imageUrlSchema, objectId } from '../../utils/validation';
import { LISTING_CONDITIONS, LISTING_STATUSES } from './listing.model';

// Stripe refuses very small payments, so listings start at BDT 100.
export const MIN_PRICE = 100;
export const MAX_PRICE = 900_000;

export const createListingSchema = z.strictObject({
  title: z.string().trim().min(5, 'Title must be at least 5 characters').max(90, 'Title must be at most 90 characters'),
  description: z
    .string()
    .trim()
    .min(20, 'Description must be at least 20 characters')
    .max(2000, 'Description must be at most 2000 characters'),
  images: z.array(imageUrlSchema).min(1, 'Add at least one photo').max(5, 'You can add up to 5 photos'),
  price: z
    .number('Price must be a number')
    .int('Price must be a whole number')
    .min(MIN_PRICE, `Price must be at least BDT ${MIN_PRICE}`)
    .max(MAX_PRICE, `Price must be at most BDT ${MAX_PRICE.toLocaleString('en-US')}`),
  categoryId: objectId,
  condition: z.enum(LISTING_CONDITIONS, 'Choose a condition'),
  location: z.string().trim().min(2, 'Enter a location').max(60, 'Location is too long'),
});

export const updateListingSchema = createListingSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

const search = z.string().trim().max(100).optional();

export const browseListingsSchema = z.object({
  ...paginationShape,
  limit: paginationShape.limit.default(12),
  search,
  /** Category slug, for example "electronics" */
  category: z.string().trim().max(60).optional(),
  condition: z.enum(LISTING_CONDITIONS).optional(),
  location: z.string().trim().max(60).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  featured: z.literal('true').optional(),
  sort: z.enum(['newest', 'price-asc', 'price-desc', 'popular']).default('newest'),
});

export const sellerListingsSchema = z.object({
  ...paginationShape,
  search,
  status: z.enum(LISTING_STATUSES).optional(),
});

export const adminListingsSchema = sellerListingsSchema.extend({
  category: objectId.optional(),
  seller: objectId.optional(),
  sort: z.enum(['newest', 'price-asc', 'price-desc', 'popular']).default('newest'),
});

export const reviewListingSchema = z
  .strictObject({
    status: z.enum(['approved', 'rejected']),
    reason: z.string().trim().max(300).optional(),
  })
  .refine((value) => value.status === 'approved' || (value.reason?.length ?? 0) >= 5, {
    message: 'Tell the seller why the listing was rejected',
    path: ['reason'],
  });

export const featureListingSchema = z.strictObject({ isFeatured: z.boolean() });

export type CreateListingInput = z.infer<typeof createListingSchema>;
export type UpdateListingInput = z.infer<typeof updateListingSchema>;
export type BrowseListingsQuery = z.infer<typeof browseListingsSchema>;
export type SellerListingsQuery = z.infer<typeof sellerListingsSchema>;
export type AdminListingsQuery = z.infer<typeof adminListingsSchema>;
export type ReviewListingInput = z.infer<typeof reviewListingSchema>;
