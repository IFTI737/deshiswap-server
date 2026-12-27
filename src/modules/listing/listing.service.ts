import { QueryFilter, Types } from 'mongoose';
import { ERROR_CODES } from '../../constants/errorCodes';
import { AppError } from '../../utils/AppError';
import { buildPagination, searchRegex, skipFor } from '../../utils/pagination';
import { ListingIndex } from '../chat/listing.index';
import { Category } from '../category/category.model';
import { notify } from '../notification/notification.service';
import { ReviewService } from '../review/review.service';
import { User } from '../user/user.model';
import { publicListingFilter } from './listing.filter';
import { IListing, Listing } from './listing.model';
import {
  AdminListingsQuery,
  BrowseListingsQuery,
  CreateListingInput,
  ReviewListingInput,
  SellerListingsQuery,
  UpdateListingInput,
} from './listing.validation';

const SORTS = {
  newest: { createdAt: -1, _id: -1 },
  popular: { views: -1, _id: -1 },
  'price-asc': { price: 1, _id: -1 },
  'price-desc': { price: -1, _id: -1 },
} as const;

/** Fields a visitor may see. Reservation and moderation details stay private. */
const PUBLIC_FIELDS = 'title description images price categoryId condition location sellerId isFeatured views createdAt';

const notFound = () => new AppError(404, 'Listing not found', ERROR_CODES.NOT_FOUND);

const assertCategory = async (categoryId: string) => {
  if (!(await Category.exists({ _id: categoryId, isActive: true }))) {
    throw new AppError(400, 'Choose a category from the list', ERROR_CODES.VALIDATION_ERROR);
  }
};

// ---------- Public ----------

const browseListings = async (query: BrowseListingsQuery) => {
  const filter: QueryFilter<IListing> = { ...publicListingFilter() };

  if (query.search) {
    const regex = searchRegex(query.search);
    filter.$or = [{ title: regex }, { description: regex }];
  }
  if (query.category) {
    const category = await Category.findOne({ slug: query.category, isActive: true }).select('_id').lean();
    // An unknown category matches nothing.
    filter.categoryId = category?._id ?? null;
  }
  if (query.condition) filter.condition = query.condition;
  if (query.location) filter.location = searchRegex(query.location);
  if (query.featured) filter.isFeatured = true;
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {
      ...(query.minPrice !== undefined ? { $gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { $lte: query.maxPrice } : {}),
    };
  }

  const [data, total] = await Promise.all([
    Listing.find(filter)
      .select(PUBLIC_FIELDS)
      .sort(SORTS[query.sort])
      .skip(skipFor(query))
      .limit(query.limit)
      .populate('categoryId', 'name slug')
      .lean(),
    Listing.countDocuments(filter),
  ]);

  return { data, pagination: buildPagination(query, total) };
};

const getPublicListing = async (id: string) => {
  const listing = await Listing.findOne({ _id: id, ...publicListingFilter() })
    .select(PUBLIC_FIELDS)
    .populate('categoryId', 'name slug')
    .lean();
  if (!listing) {
    throw notFound();
  }

  const [seller, sellerRating, sellerReviews, related] = await Promise.all([
    User.findById(listing.sellerId).select('name image businessName businessDescription createdAt').lean(),
    ReviewService.getSellerRating(listing.sellerId),
    ReviewService.getSellerReviews(listing.sellerId),
    Listing.find({ ...publicListingFilter(), _id: { $ne: listing._id }, categoryId: listing.categoryId })
      .select(PUBLIC_FIELDS)
      .sort({ createdAt: -1 })
      .limit(4)
      .populate('categoryId', 'name slug')
      .lean(),
  ]);

  return { listing, seller: seller && { ...seller, ...sellerRating }, sellerReviews, related };
};

const addView = async (id: string) => {
  await Listing.updateOne({ _id: id, ...publicListingFilter() }, { $inc: { views: 1 } }, { timestamps: false });
};

// ---------- Seller ----------

const getSellerListings = async (sellerId: string, query: SellerListingsQuery) => {
  const filter: QueryFilter<IListing> = { sellerId, isDeleted: false };
  if (query.status) filter.status = query.status;
  if (query.search) filter.title = searchRegex(query.search);

  const [data, total] = await Promise.all([
    Listing.find(filter)
      .sort(SORTS.newest)
      .skip(skipFor(query))
      .limit(query.limit)
      .populate('categoryId', 'name slug')
      .lean(),
    Listing.countDocuments(filter),
  ]);
  return { data, pagination: buildPagination(query, total) };
};

/** Always filtered by sellerId, so a seller can never open another seller's listing. */
const getOwnListing = async (sellerId: string, id: string) => {
  const listing = await Listing.findOne({ _id: id, sellerId, isDeleted: false }).lean();
  if (!listing) {
    throw notFound();
  }
  return listing;
};

const createListing = async (sellerId: string, input: CreateListingInput) => {
  await assertCategory(input.categoryId);
  return Listing.create({ ...input, sellerId, status: 'pending' });
};

/** A listing that is sold, or that a buyer is paying for right now, must not change. */
const editableFilter = (sellerId: string, id: string): QueryFilter<IListing> => ({
  _id: id,
  sellerId,
  isDeleted: false,
  status: { $ne: 'sold' },
  $or: [{ reservedUntil: null }, { reservedUntil: { $lte: new Date() } }],
});

const explainLocked = async (sellerId: string, id: string): Promise<AppError> => {
  const listing = await getOwnListing(sellerId, id);
  return new AppError(
    409,
    listing.status === 'sold'
      ? 'A sold listing cannot be changed'
      : 'A buyer is paying for this product right now. Please try again in a few minutes.',
    ERROR_CODES.INVALID_TRANSITION
  );
};

const updateListing = async (sellerId: string, id: string, input: UpdateListingInput) => {
  if (input.categoryId) {
    await assertCategory(input.categoryId);
  }

  // Every edit is checked by an admin again before buyers can see it.
  const listing = await Listing.findOneAndUpdate(
    editableFilter(sellerId, id),
    { $set: { ...input, status: 'pending', rejectionReason: null } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!listing) {
    throw await explainLocked(sellerId, id);
  }
  return listing;
};

const deleteListing = async (sellerId: string, id: string) => {
  const listing = await Listing.findOne({ _id: id, sellerId, isDeleted: false }).select('status').lean();
  // A sold listing may be removed from the list; its order keeps its own copy of the details.
  const filter = listing?.status === 'sold' ? { _id: id, sellerId } : editableFilter(sellerId, id);

  const deleted = await Listing.findOneAndUpdate(filter, { $set: { isDeleted: true, isFeatured: false } });
  if (!deleted) {
    throw await explainLocked(sellerId, id);
  }
};

// ---------- Admin ----------

const getAdminListings = async (query: AdminListingsQuery) => {
  const filter: QueryFilter<IListing> = { isDeleted: false };
  if (query.status) filter.status = query.status;
  if (query.search) filter.title = searchRegex(query.search);
  if (query.category) filter.categoryId = query.category;
  if (query.seller) filter.sellerId = query.seller;

  const [data, total] = await Promise.all([
    Listing.find(filter)
      .sort(SORTS[query.sort])
      .skip(skipFor(query))
      .limit(query.limit)
      .populate('categoryId', 'name slug')
      .populate('sellerId', 'name email businessName')
      .lean(),
    Listing.countDocuments(filter),
  ]);
  return { data, pagination: buildPagination(query, total) };
};

const notifyPriceDrop = async (listing: IListing, oldPrice: number) => {
  const fans = await User.find({ wishlist: listing._id }).select('_id').lean();
  await notify(
    fans.map((fan) => fan._id),
    {
      type: 'wishlist',
      title: 'Price drop',
      message: `"${listing.title}" is now BDT ${listing.price.toLocaleString('en-US')} (was BDT ${oldPrice.toLocaleString('en-US')}).`,
      link: `/listings/${listing._id.toString()}`,
    }
  );
};

const reviewListing = async (id: string, { status, reason }: ReviewListingInput) => {
  const before = await Listing.findOneAndUpdate(
    { _id: id, isDeleted: false, status: status === 'approved' ? { $in: ['pending', 'rejected'] } : { $in: ['pending', 'approved'] } },
    status === 'approved'
      ? [{ $set: { status: 'approved', rejectionReason: null, lastApprovedPrice: '$price' } }]
      : { $set: { status: 'rejected', rejectionReason: reason, isFeatured: false } },
    { returnDocument: 'before', updatePipeline: status === 'approved' }
  ).lean();
  if (!before) {
    throw new AppError(409, 'This listing cannot be changed any more', ERROR_CODES.INVALID_TRANSITION);
  }

  await notify(before.sellerId, {
    type: 'listing',
    title: status === 'approved' ? 'Listing approved' : 'Listing rejected',
    message:
      status === 'approved' ? `"${before.title}" is now live on DeshiSwap.` : `"${before.title}" was rejected: ${reason}`,
    link: '/dashboard/seller/listings',
  });

  if (status === 'approved') {
    await ListingIndex.refresh([before]);
  }
  if (status === 'approved' && before.lastApprovedPrice && before.price < before.lastApprovedPrice) {
    await notifyPriceDrop(before, before.lastApprovedPrice);
  }
};

const setFeatured = async (id: string, isFeatured: boolean) => {
  const listing = await Listing.findOneAndUpdate(
    { _id: id, isDeleted: false, ...(isFeatured ? { status: 'approved' } : {}) },
    { $set: { isFeatured } },
    { returnDocument: 'after' }
  );
  if (!listing) {
    throw new AppError(409, 'Only active listings can be featured', ERROR_CODES.INVALID_TRANSITION);
  }
  return listing;
};

const removeListing = async (id: string) => {
  const listing = await Listing.findOneAndUpdate({ _id: id, isDeleted: false }, { $set: { isDeleted: true, isFeatured: false } });
  if (!listing) {
    throw notFound();
  }
  await notify(listing.sellerId, {
    type: 'listing',
    title: 'Listing removed',
    message: `"${listing.title}" was removed by an admin because it breaks the marketplace rules.`,
    link: '/dashboard/seller/listings',
  });
};

/** Called when a seller is banned, suspended or allowed back. */
export const setSellerListingsHidden = (sellerId: string | Types.ObjectId, isHidden: boolean) =>
  Listing.updateMany({ sellerId }, { $set: { isHidden } });

export const ListingService = {
  browseListings,
  getPublicListing,
  addView,
  getSellerListings,
  getOwnListing,
  createListing,
  updateListing,
  deleteListing,
  getAdminListings,
  reviewListing,
  setFeatured,
  removeListing,
};
