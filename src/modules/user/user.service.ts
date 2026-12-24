import mongoose, { QueryFilter, Types } from 'mongoose';
import { ERROR_CODES } from '../../constants/errorCodes';
import { USER_ROLES } from '../../constants/roles';
import { AuthenticatedUser } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { buildPagination, searchRegex, skipFor } from '../../utils/pagination';
import { publicListingFilter } from '../listing/listing.filter';
import { Listing } from '../listing/listing.model';
import { setSellerListingsHidden } from '../listing/listing.service';
import { notify } from '../notification/notification.service';
import { Order } from '../order/order.model';
import { SellerApplication } from '../sellerApplication/sellerApplication.model';
import { IUser, User } from './user.model';
import { UpdateProfileInput, UsersQuery } from './user.validation';

const PROFILE_FIELDS = 'name email image phone address role sellerStatus businessName businessDescription isBanned createdAt';

const notFound = () => new AppError(404, 'User not found', ERROR_CODES.NOT_FOUND);

const getProfile = (userId: string) => User.findById(userId).select(PROFILE_FIELDS).lean();

const updateProfile = async (user: AuthenticatedUser, input: UpdateProfileInput) => {
  const { businessName, businessDescription, ...personal } = input;
  // Business details belong to approved sellers; everyone else changes them in the application.
  const business =
    user.sellerStatus === 'approved'
      ? { ...(businessName ? { businessName } : {}), ...(businessDescription ? { businessDescription } : {}) }
      : {};

  return User.findByIdAndUpdate(user.id, { $set: { ...personal, ...business } }, { returnDocument: 'after', runValidators: true })
    .select(PROFILE_FIELDS)
    .lean();
};

// ---------- Wishlist ----------

const getWishlist = async (userId: string) => {
  const user = await User.findById(userId).select('wishlist').lean();
  const listings = await Listing.find({ _id: { $in: user?.wishlist ?? [] }, ...publicListingFilter() })
    .select('title description images price categoryId condition location sellerId isFeatured views createdAt')
    .populate('categoryId', 'name slug')
    .lean();

  // Newest saved first, the same order as the wishlist itself.
  const byId = new Map(listings.map((listing) => [listing._id.toString(), listing]));
  return [...(user?.wishlist ?? [])].reverse().flatMap((id) => byId.get(id.toString()) ?? []);
};

const addToWishlist = async (userId: string, listingId: string) => {
  if (!(await Listing.exists({ _id: listingId, ...publicListingFilter() }))) {
    throw new AppError(404, 'Listing not found', ERROR_CODES.NOT_FOUND);
  }
  await User.updateOne({ _id: userId }, { $addToSet: { wishlist: listingId } });
};

const removeFromWishlist = async (userId: string, listingId: string) => {
  await User.updateOne({ _id: userId }, { $pull: { wishlist: listingId } });
};

// ---------- Admin ----------

const getUsers = async (query: UsersQuery) => {
  const filter: QueryFilter<IUser> = { role: query.role };
  if (query.sellerStatus) filter.sellerStatus = query.sellerStatus;
  if (query.banned) filter.isBanned = query.banned === 'true' ? true : { $ne: true };
  if (query.search) {
    const regex = searchRegex(query.search);
    filter.$or = [{ name: regex }, { email: regex }, { businessName: regex }];
  }

  const [data, total] = await Promise.all([
    User.find(filter).select(PROFILE_FIELDS).sort({ createdAt: -1, _id: -1 }).skip(skipFor(query)).limit(query.limit).lean(),
    User.countDocuments(filter),
  ]);
  return { data, pagination: buildPagination(query, total) };
};

/** One user with recent orders, and for sellers also their listings and sales. */
const getUserDetails = async (id: string) => {
  const user = await getProfile(id);
  if (!user) {
    throw notFound();
  }

  const orderFields = 'listing amount status paymentStatus createdAt';
  const [orders, listings, sales] = await Promise.all([
    Order.find({ buyerId: id }).select(orderFields).sort({ createdAt: -1 }).limit(10).lean(),
    Listing.find({ sellerId: id, isDeleted: false }).select('title price status createdAt').sort({ createdAt: -1 }).limit(10).lean(),
    Order.find({ sellerId: id, paymentStatus: { $in: ['paid', 'refunded'] } })
      .select(orderFields)
      .sort({ createdAt: -1 })
      .limit(10)
      .lean(),
  ]);
  return { user, orders, listings, sales };
};

const setBanned = async (id: string, isBanned: boolean) => {
  const user = await User.findOneAndUpdate(
    { _id: id, role: { $ne: USER_ROLES.ADMIN } },
    { $set: { isBanned } },
    { returnDocument: 'after' }
  );
  if (!user) {
    throw notFound();
  }

  if (user.role === USER_ROLES.SELLER) {
    await setSellerListingsHidden(user._id, isBanned || user.sellerStatus !== 'approved');
  }
  if (isBanned) {
    // Signs the user out everywhere. Better Auth keeps its sessions in this collection.
    await mongoose.connection.collection('sessions').deleteMany({ userId: { $in: [user._id, user._id.toString()] } });
  }
};

const setSellerStatus = async (id: string, sellerStatus: 'approved' | 'suspended', adminId: string) => {
  const user = await User.findOne({ _id: id, role: { $ne: USER_ROLES.ADMIN } });
  if (!user) {
    throw notFound();
  }
  if (sellerStatus === 'suspended' && user.sellerStatus !== 'approved') {
    throw new AppError(409, 'Only an approved seller can be suspended', ERROR_CODES.INVALID_TRANSITION);
  }

  user.role = USER_ROLES.SELLER;
  user.sellerStatus = sellerStatus;
  user.businessName ??= user.name;
  await user.save();
  await setSellerListingsHidden(user._id, sellerStatus === 'suspended' || Boolean(user.isBanned));

  if (sellerStatus === 'approved') {
    // Closes an application that was still waiting, so it does not stay in the queue.
    await SellerApplication.updateMany(
      { userId: user._id, status: 'pending' },
      { $set: { status: 'approved', reviewedBy: new Types.ObjectId(adminId), reviewedAt: new Date() } }
    );
  }

  await notify(user._id, {
    type: 'seller',
    title: sellerStatus === 'approved' ? 'You can sell on DeshiSwap' : 'Seller account suspended',
    message:
      sellerStatus === 'approved'
        ? 'An admin approved your seller account. You can post listings now.'
        : 'An admin suspended your seller account. Your listings are hidden, but you can still buy.',
    link: '/dashboard',
  });
};

export const UserService = {
  getProfile,
  updateProfile,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  getUsers,
  getUserDetails,
  setBanned,
  setSellerStatus,
};
