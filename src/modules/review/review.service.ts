import { QueryFilter, Types } from 'mongoose';
import { ERROR_CODES } from '../../constants/errorCodes';
import { AppError } from '../../utils/AppError';
import { buildPagination, searchRegex, skipFor } from '../../utils/pagination';
import { notify } from '../notification/notification.service';
import { Order } from '../order/order.model';
import { IReview, Review } from './review.model';
import { CreateReviewInput, ReviewsQuery } from './review.validation';

const createReview = async (reviewerId: string, { orderId, rating, comment }: CreateReviewInput) => {
  const order = await Order.findOne({ _id: orderId, buyerId: reviewerId }).lean();
  if (!order) {
    throw new AppError(404, 'Order not found', ERROR_CODES.NOT_FOUND);
  }
  if (order.status !== 'delivered') {
    throw new AppError(409, 'You can review an order only after it is delivered', ERROR_CODES.INVALID_TRANSITION);
  }
  if (await Review.exists({ orderId })) {
    throw new AppError(409, 'You already reviewed this order', ERROR_CODES.DUPLICATE_RESOURCE);
  }

  // The unique index on orderId stops two requests sent at the same moment.
  const review = await Review.create({
    orderId,
    reviewerId,
    sellerId: order.sellerId,
    listingId: order.listingId,
    rating,
    comment,
  });
  await notify(order.sellerId, {
    type: 'order',
    title: 'New review',
    message: `A buyer gave you ${rating} out of 5 for "${order.listing.title}".`,
    link: '/dashboard/seller/sales',
  });
  return review;
};

const getSellerRating = async (sellerId: Types.ObjectId) => {
  const [row] = await Review.aggregate<{ rating: number; reviewCount: number }>([
    { $match: { sellerId, isRemoved: false } },
    { $group: { _id: null, rating: { $avg: '$rating' }, reviewCount: { $sum: 1 } } },
    { $project: { _id: 0, rating: { $round: ['$rating', 1] }, reviewCount: 1 } },
  ]);
  return row ?? { rating: 0, reviewCount: 0 };
};

const getSellerReviews = (sellerId: Types.ObjectId) =>
  Review.find({ sellerId, isRemoved: false })
    .sort({ createdAt: -1 })
    .limit(5)
    .select('rating comment createdAt reviewerId')
    .populate('reviewerId', 'name image')
    .lean();

/** Good reviews for the testimonials on the home page. */
const getTestimonials = () =>
  Review.find({ isRemoved: false, rating: { $gte: 4 } })
    .sort({ createdAt: -1 })
    .limit(6)
    .select('rating comment createdAt reviewerId')
    .populate('reviewerId', 'name image')
    .lean();

const listReviews = async (filter: QueryFilter<IReview>, query: ReviewsQuery) => {
  if (query.rating) filter.rating = query.rating;
  if (query.search) filter.comment = searchRegex(query.search);

  const [data, total] = await Promise.all([
    Review.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skipFor(query))
      .limit(query.limit)
      .populate('listingId', 'title images')
      .populate('sellerId', 'name businessName')
      .populate('reviewerId', 'name email image')
      .lean(),
    Review.countDocuments(filter),
  ]);
  return { data, pagination: buildPagination(query, total) };
};

const getMyReviews = (reviewerId: string, query: ReviewsQuery) => listReviews({ reviewerId, isRemoved: false }, query);
const getAllReviews = (query: ReviewsQuery) => listReviews({ isRemoved: false }, query);

const removeReview = async (id: string) => {
  const review = await Review.findOneAndUpdate({ _id: id, isRemoved: false }, { $set: { isRemoved: true } });
  if (!review) {
    throw new AppError(404, 'Review not found', ERROR_CODES.NOT_FOUND);
  }
};

export const ReviewService = {
  createReview,
  getSellerRating,
  getSellerReviews,
  getTestimonials,
  getMyReviews,
  getAllReviews,
  removeReview,
};
