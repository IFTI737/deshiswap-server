import { z } from 'zod';

export const objectId = z.string().regex(/^[0-9a-f]{24}$/i, 'Invalid id');

/** For routes like /listings/:id */
export const idParamSchema = z.object({ id: objectId });

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^(?:\+?88)?01[3-9]\d{8}$/, 'Enter a valid Bangladeshi mobile number, like 01712345678');

export const imageUrlSchema = z
  .url('Image must be a valid link')
  .max(500)
  .refine((value) => value.startsWith('https://'), 'Image link must start with https://');
