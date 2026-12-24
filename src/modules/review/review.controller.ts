import { catchAsync } from '../../utils/catchAsync';
import { currentUser, paramId, validBody, validQuery } from '../../utils/currentUser';
import { sendPaginated } from '../../utils/pagination';
import { sendResponse } from '../../utils/sendResponse';
import { ReviewService } from './review.service';

const getTestimonials = catchAsync(async (_req, res) => {
  sendResponse(res, { message: 'Testimonials loaded', data: await ReviewService.getTestimonials() });
});

const createReview = catchAsync(async (req, res) => {
  const review = await ReviewService.createReview(currentUser(req).id, validBody(req));
  sendResponse(res, { statusCode: 201, message: 'Thank you for your review', data: review });
});

const getMyReviews = catchAsync(async (req, res) => {
  sendPaginated(res, 'Reviews loaded', await ReviewService.getMyReviews(currentUser(req).id, validQuery(req)));
});

const getAllReviews = catchAsync(async (req, res) => {
  sendPaginated(res, 'Reviews loaded', await ReviewService.getAllReviews(validQuery(req)));
});

const removeReview = catchAsync(async (req, res) => {
  await ReviewService.removeReview(paramId(req));
  sendResponse(res, { message: 'Review removed', data: null });
});

export const ReviewController = { getTestimonials, createReview, getMyReviews, getAllReviews, removeReview };
