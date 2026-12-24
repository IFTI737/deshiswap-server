import { Router } from 'express';
import env from '../../config/env';
import { ERROR_CODES } from '../../constants/errorCodes';
import { authenticate } from '../../middlewares/authenticate';
import { uploadLimiter } from '../../middlewares/rateLimit';
import { singleFile } from '../../middlewares/singleFile';
import { AppError } from '../../utils/AppError';
import { catchAsync } from '../../utils/catchAsync';
import { sendResponse } from '../../utils/sendResponse';

const router = Router();

/** The browser sends the picture here, and only this server knows the imgbb key. */
const uploadToImgbb = async (buffer: Buffer): Promise<string> => {
  if (!env.IMGBB_API_KEY) {
    throw new AppError(503, 'Image upload is not set up yet', ERROR_CODES.SERVICE_UNAVAILABLE);
  }

  const form = new FormData();
  form.append('image', buffer.toString('base64'));

  try {
    const response = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(env.IMGBB_API_KEY)}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    const body = (await response.json()) as { data?: { url?: string } };
    if (response.ok && body.data?.url) {
      return body.data.url;
    }
    console.error('imgbb rejected the upload with status', response.status);
  } catch (error) {
    console.error('imgbb could not be reached:', error instanceof Error ? error.name : 'unknown error');
  }
  throw new AppError(502, 'The image could not be uploaded. Please try again.', ERROR_CODES.SERVICE_UNAVAILABLE);
};

router.post(
  '/images',
  authenticate,
  uploadLimiter,
  // Vercel accepts request bodies up to 4.5 MB.
  singleFile({
    maxMb: 4,
    types: ['image/jpeg', 'image/png', 'image/webp'],
    typeMessage: 'Please choose a JPG, PNG or WebP image',
  }),
  catchAsync(async (req, res) => {
    if (!req.file) {
      throw new AppError(400, 'Please choose an image', ERROR_CODES.VALIDATION_ERROR);
    }
    sendResponse(res, { statusCode: 201, message: 'Image uploaded', data: { url: await uploadToImgbb(req.file.buffer) } });
  })
);

export const UploadRoutes = router;
