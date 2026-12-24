import { z } from 'zod';
import { imageUrlSchema } from '../../utils/validation';

export const createCategorySchema = z.strictObject({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(40, 'Name is too long'),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(200, 'Description is too long'),
  image: imageUrlSchema,
  isActive: z.boolean().default(true),
});

// Rebuilt without the default, so a missing isActive never switches a category back on.
export const updateCategorySchema = createCategorySchema
  .extend({ isActive: z.boolean() })
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
