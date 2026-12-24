import { PipelineStage, Types } from 'mongoose';
import { Category } from '../category/category.model';
import { Listing } from '../listing/listing.model';
import { Order } from '../order/order.model';
import { Payment } from '../payment/payment.model';
import { Review } from '../review/review.model';
import { SellerApplication } from '../sellerApplication/sellerApplication.model';
import { User } from '../user/user.model';

/** All numbers on the three dashboards come from these aggregation pipelines. */

const MONTHS = 6;
const TIMEZONE = 'Asia/Dhaka';

/** The last six months as "2026-12", oldest first, in Bangladesh time. */
const lastMonths = (): string[] => {
  const [year, month] = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit' })
    .format(new Date())
    .split('-')
    .map(Number);
  return Array.from({ length: MONTHS }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - (MONTHS - 1 - index), 1)).toISOString().slice(0, 7)
  );
};

const monthlyPipeline = (match: Record<string, unknown>, value: unknown = 1, dateField = 'createdAt'): PipelineStage[] => [
  { $match: { ...match, [dateField]: { $gte: new Date(`${lastMonths()[0]}-01T00:00:00+06:00`) } } },
  { $group: { _id: { $dateToString: { date: `$${dateField}`, format: '%Y-%m', timezone: TIMEZONE } }, value: { $sum: value } } },
  { $sort: { _id: 1 } },
];

type Row = { _id: string; value: number };

/** Joins several monthly results into one row per month, with 0 for empty months. */
const mergeMonths = <K extends string>(series: Record<K, Row[]>) =>
  lastMonths().map((month) => ({
    month,
    ...(Object.fromEntries(
      Object.entries<Row[]>(series).map(([name, rows]) => [name, rows.find((row) => row._id === month)?.value ?? 0])
    ) as Record<K, number>),
  }));

const countBy = (field: string, match: Record<string, unknown> = {}): PipelineStage[] => [
  { $match: match },
  { $group: { _id: `$${field}`, value: { $sum: 1 } } },
];

const toCounts = (rows: Row[], keys: readonly string[]): Record<string, number> =>
  Object.fromEntries(keys.map((key) => [key, rows.find((row) => row._id === key)?.value ?? 0]));

const LISTING_KEYS = ['approved', 'pending', 'sold', 'rejected'] as const;

const recentOrders = (match: Record<string, unknown>) =>
  Order.find(match).select('listing amount status paymentStatus createdAt').sort({ createdAt: -1 }).limit(5).lean();

const getBuyerStats = async (userId: string) => {
  const buyerId = new Types.ObjectId(userId);

  const [[orders], [wishlist], monthlySpending, latestOrders, latestReviews] = await Promise.all([
    Order.aggregate<{ total: number; spent: number }>([
      { $match: { buyerId } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          spent: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } },
        },
      },
      { $project: { _id: 0 } },
    ]),
    User.aggregate<{ count: number }>([
      { $match: { _id: buyerId } },
      { $project: { _id: 0, count: { $size: { $ifNull: ['$wishlist', []] } } } },
    ]),
    Payment.aggregate<Row>(monthlyPipeline({ buyerId, status: 'paid' }, '$amount', 'paidAt')),
    recentOrders({ buyerId }),
    Review.find({ reviewerId: buyerId, isRemoved: false })
      .select('rating comment createdAt listingId')
      .sort({ createdAt: -1 })
      .limit(3)
      .populate('listingId', 'title')
      .lean(),
  ]);

  return {
    totalOrders: orders?.total ?? 0,
    totalSpent: orders?.spent ?? 0,
    wishlistCount: wishlist?.count ?? 0,
    monthly: mergeMonths({ spent: monthlySpending }),
    recentOrders: latestOrders,
    recentReviews: latestReviews,
  };
};

const getSellerStats = async (userId: string) => {
  const sellerId = new Types.ObjectId(userId);
  const received = { sellerId, paymentStatus: { $in: ['paid', 'refunded'] } };

  const [listingRows, [orders], monthlyRevenue, monthlyOrders, latestOrders] = await Promise.all([
    Listing.aggregate<Row>(countBy('status', { sellerId, isDeleted: false })),
    Order.aggregate<{ total: number; revenue: number; pendingShipments: number }>([
      { $match: received },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          revenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } },
          pendingShipments: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
        },
      },
      { $project: { _id: 0 } },
    ]),
    Payment.aggregate<Row>(monthlyPipeline({ sellerId, status: 'paid' }, '$amount', 'paidAt')),
    Order.aggregate<Row>(monthlyPipeline(received)),
    recentOrders(received),
  ]);

  return {
    listings: toCounts(listingRows, LISTING_KEYS),
    totalOrders: orders?.total ?? 0,
    totalRevenue: orders?.revenue ?? 0,
    pendingShipments: orders?.pendingShipments ?? 0,
    monthly: mergeMonths({ revenue: monthlyRevenue, orders: monthlyOrders }),
    recentOrders: latestOrders,
  };
};

const getAdminStats = async () => {
  const [
    roleRows,
    sellerRows,
    listingRows,
    orderRows,
    [revenue],
    monthlyRevenue,
    monthlyListings,
    monthlyOrders,
    popularCategories,
    topSellers,
    applicationRows,
    monthlyApplications,
    monthlyApprovals,
  ] = await Promise.all([
    User.aggregate<Row>(countBy('role')),
    User.aggregate<Row>(countBy('sellerStatus', { role: 'seller' })),
    Listing.aggregate<Row>(countBy('status', { isDeleted: false })),
    Order.aggregate<Row>(countBy('status')),
    Payment.aggregate<{ total: number }>([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
      { $project: { _id: 0 } },
    ]),
    Payment.aggregate<Row>(monthlyPipeline({ status: 'paid' }, '$amount', 'paidAt')),
    Listing.aggregate<Row>(monthlyPipeline({})),
    Order.aggregate<Row>(monthlyPipeline({})),
    Category.aggregate<{ name: string; count: number }>([
      { $lookup: { from: 'listings', localField: '_id', foreignField: 'categoryId', as: 'listings' } },
      {
        $project: {
          _id: 0,
          name: 1,
          count: { $size: { $filter: { input: '$listings', cond: { $eq: ['$$this.isDeleted', false] } } } },
        },
      },
      { $sort: { count: -1, name: 1 } },
      { $limit: 6 },
    ]),
    Order.aggregate<{ sellerId: string; name: string; listings: number; orders: number; revenue: number }>([
      { $match: { paymentStatus: 'paid' } },
      { $group: { _id: '$sellerId', orders: { $sum: 1 }, revenue: { $sum: '$amount' } } },
      { $sort: { revenue: -1 } },
      { $limit: 5 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'seller' } },
      {
        $lookup: {
          from: 'listings',
          localField: '_id',
          foreignField: 'sellerId',
          pipeline: [{ $match: { isDeleted: false } }, { $count: 'total' }],
          as: 'listings',
        },
      },
      {
        $project: {
          _id: 0,
          sellerId: '$_id',
          name: { $ifNull: [{ $first: '$seller.businessName' }, { $first: '$seller.name' }] },
          listings: { $ifNull: [{ $first: '$listings.total' }, 0] },
          orders: 1,
          revenue: 1,
        },
      },
    ]),
    SellerApplication.aggregate<Row>(countBy('status')),
    SellerApplication.aggregate<Row>(monthlyPipeline({})),
    SellerApplication.aggregate<Row>(monthlyPipeline({ status: 'approved' }, 1, 'reviewedAt')),
  ]);

  const roles = toCounts(roleRows, ['user', 'seller', 'admin']);
  return {
    users: roles.user + roles.seller + roles.admin,
    buyers: roles.user,
    sellers: { total: roles.seller, ...toCounts(sellerRows, ['approved', 'pending', 'rejected', 'suspended']) },
    listings: toCounts(listingRows, LISTING_KEYS),
    totalOrders: orderRows.reduce((sum, row) => sum + row.value, 0),
    totalRevenue: revenue?.total ?? 0,
    applications: toCounts(applicationRows, ['pending', 'approved', 'rejected']),
    monthly: mergeMonths({
      revenue: monthlyRevenue,
      listings: monthlyListings,
      orders: monthlyOrders,
      applications: monthlyApplications,
      approvals: monthlyApprovals,
    }),
    popularCategories,
    topSellers,
  };
};

export const StatsService = { getBuyerStats, getSellerStats, getAdminStats };
