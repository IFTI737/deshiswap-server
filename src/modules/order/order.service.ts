import { QueryFilter } from 'mongoose';
import { ERROR_CODES } from '../../constants/errorCodes';
import { USER_ROLES } from '../../constants/roles';
import { AuthenticatedUser } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { buildPagination, searchRegex, skipFor } from '../../utils/pagination';
import { publicListingFilter } from '../listing/listing.filter';
import { Listing } from '../listing/listing.model';
import { notify } from '../notification/notification.service';
import { Payment } from '../payment/payment.model';
import { PaymentService } from '../payment/payment.service';
import { refundPayment, releaseReservation } from '../payment/payment.settle';
import { Review } from '../review/review.model';
import { User } from '../user/user.model';
import { IOrder, Order, OrderStatus } from './order.model';
import { AdminOrdersQuery, CreateOrderInput, MyOrdersQuery, OrderStatusInput } from './order.validation';

const notFound = () => new AppError(404, 'Order not found', ERROR_CODES.NOT_FOUND);
const orderLink = (id: unknown) => `/orders/${String(id)}`;

const createOrder = async (buyerId: string, { listingId, shippingAddress }: CreateOrderInput) => {
  const listing = await Listing.findOne({ _id: listingId, ...publicListingFilter() }).lean();
  if (!listing) {
    throw new AppError(409, 'This product is not available any more', ERROR_CODES.LISTING_UNAVAILABLE);
  }
  if (listing.sellerId.toString() === buyerId) {
    throw new AppError(403, 'You cannot buy your own product', ERROR_CODES.FORBIDDEN);
  }

  // Pressing Buy Now twice updates the same unpaid order instead of making a second one.
  return Order.findOneAndUpdate(
    { buyerId, listingId, status: 'pending' },
    {
      $set: {
        sellerId: listing.sellerId,
        listing: { title: listing.title, image: listing.images[0], condition: listing.condition },
        amount: listing.price,
        shippingAddress,
      },
      $setOnInsert: { paymentStatus: 'unpaid', timeline: [{ status: 'pending', at: new Date() }] },
    },
    { upsert: true, returnDocument: 'after', runValidators: true }
  ).lean();
};

const findOrders = async (filter: QueryFilter<IOrder>, query: { page: number; limit: number }) => {
  const [data, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skipFor(query))
      .limit(query.limit)
      .populate('buyerId', 'name email')
      .populate('sellerId', 'name businessName')
      .lean(),
    Order.countDocuments(filter),
  ]);
  return { data, pagination: buildPagination(query, total) };
};

/** A seller receives an order only after it was paid. */
const PAID_ONLY = { paymentStatus: { $in: ['paid', 'refunded'] } } satisfies QueryFilter<IOrder>;

const getMyOrders = async (userId: string, query: MyOrdersQuery) => {
  const filter: QueryFilter<IOrder> = query.as === 'seller' ? { sellerId: userId, ...PAID_ONLY } : { buyerId: userId };
  if (query.status) filter.status = query.status;

  const result = await findOrders(filter, query);
  const reviews = await Review.find({ orderId: { $in: result.data.map((order) => order._id) } }).select('orderId').lean();
  const reviewed = new Set(reviews.map((review) => review.orderId.toString()));
  return { ...result, data: result.data.map((order) => ({ ...order, isReviewed: reviewed.has(order._id.toString()) })) };
};

const getOrder = async (user: AuthenticatedUser, id: string) => {
  const access: QueryFilter<IOrder> =
    user.role === USER_ROLES.ADMIN ? {} : { $or: [{ buyerId: user.id }, { sellerId: user.id, ...PAID_ONLY }] };

  const order = await Order.findOne({ _id: id, ...access })
    .populate('buyerId', 'name email phone')
    .populate('sellerId', 'name businessName email phone image')
    .lean();
  if (!order) {
    throw notFound();
  }

  const [payment, review] = await Promise.all([
    Payment.findOne({ orderId: id, status: { $in: ['paid', 'refunded'] } }).select('transactionId amount method status paidAt').lean(),
    Review.findOne({ orderId: id, isRemoved: false }).select('rating comment createdAt').lean(),
  ]);
  return { ...order, payment, review, isReviewed: Boolean(await Review.exists({ orderId: id })) };
};

const cancelOrder = async (order: IOrder) => {
  await PaymentService.closeCheckout(order._id.toString());

  const cancelled = await Order.findOneAndUpdate(
    { _id: order._id, status: 'pending', paymentStatus: { $ne: 'paid' } },
    { $set: { status: 'cancelled' }, $push: { timeline: { status: 'cancelled', at: new Date() } } }
  );
  if (!cancelled) {
    throw new AppError(409, 'This order cannot be cancelled any more', ERROR_CODES.INVALID_TRANSITION);
  }
  await releaseReservation(order.listingId, order.buyerId);
};

/** Which status each side of the order may set, and from which status. */
const STEPS: Record<Exclude<OrderStatusInput, 'cancelled'>, { from: OrderStatus; by: ('buyer' | 'seller')[] }> = {
  shipped: { from: 'confirmed', by: ['seller'] },
  delivered: { from: 'shipped', by: ['buyer', 'seller'] },
};

const updateStatus = async (userId: string, id: string, status: OrderStatusInput) => {
  const order = await Order.findOne({ _id: id, $or: [{ buyerId: userId }, { sellerId: userId, ...PAID_ONLY }] }).lean();
  if (!order) {
    throw notFound();
  }
  const side = order.buyerId.toString() === userId ? 'buyer' : 'seller';

  if (status === 'cancelled') {
    if (side !== 'buyer' || order.status !== 'pending') {
      throw new AppError(409, 'Only an unpaid order can be cancelled. Ask for a refund instead.', ERROR_CODES.INVALID_TRANSITION);
    }
    return cancelOrder(order);
  }

  const step = STEPS[status];
  if (!step.by.includes(side)) {
    throw new AppError(403, 'Only the seller can mark an order as shipped', ERROR_CODES.FORBIDDEN);
  }
  if (order.refundRequest?.status === 'requested') {
    throw new AppError(409, 'Please wait until the refund request is answered', ERROR_CODES.INVALID_TRANSITION);
  }

  const updated = await Order.findOneAndUpdate(
    { _id: id, status: step.from, 'refundRequest.status': { $ne: 'requested' } },
    { $set: { status }, $push: { timeline: { status, at: new Date() } } }
  );
  if (!updated) {
    throw new AppError(409, `Only ${step.from} orders can be marked as ${status}`, ERROR_CODES.INVALID_TRANSITION);
  }

  await notify(side === 'buyer' ? order.sellerId : order.buyerId, {
    type: 'order',
    title: status === 'shipped' ? 'Order shipped' : 'Order delivered',
    message:
      status === 'shipped'
        ? `"${order.listing.title}" is on the way to you.`
        : `"${order.listing.title}" was marked as delivered.${side === 'seller' ? ' You can now review the seller.' : ''}`,
    link: orderLink(id),
  });
};

const requestRefund = async (buyerId: string, id: string, reason: string) => {
  const order = await Order.findOneAndUpdate(
    { _id: id, buyerId, status: { $in: ['confirmed', 'shipped', 'delivered'] }, paymentStatus: 'paid', refundRequest: null },
    { $set: { refundRequest: { status: 'requested', reason, requestedAt: new Date() } } }
  );
  if (!order) {
    if (!(await Order.exists({ _id: id, buyerId }))) throw notFound();
    throw new AppError(409, 'A refund cannot be requested for this order', ERROR_CODES.INVALID_TRANSITION);
  }

  const admins = await User.find({ role: USER_ROLES.ADMIN }).select('_id').lean();
  const notification = {
    type: 'order',
    title: 'Refund requested',
    message: `The buyer asked for a refund on "${order.listing.title}".`,
    link: orderLink(id),
  } as const;
  await notify([order.sellerId, ...admins.map((admin) => admin._id)], notification);
};

// ---------- Admin ----------

const getAdminOrders = async (query: AdminOrdersQuery) => {
  const filter: QueryFilter<IOrder> = {};
  if (query.status) filter.status = query.status;
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus;
  if (query.refund) filter['refundRequest.status'] = query.refund;
  if (query.from || query.to) {
    // Dates are days in Bangladesh (UTC+6).
    filter.createdAt = {
      ...(query.from ? { $gte: new Date(`${query.from}T00:00:00+06:00`) } : {}),
      ...(query.to ? { $lte: new Date(`${query.to}T23:59:59.999+06:00`) } : {}),
    };
  }
  if (query.search) {
    if (/^[0-9a-f]{24}$/i.test(query.search)) {
      filter._id = query.search;
    } else {
      const regex = searchRegex(query.search);
      const users = await User.find({ $or: [{ name: regex }, { email: regex }] }).select('_id').limit(200).lean();
      const ids = users.map((user) => user._id);
      filter.$or = [{ buyerId: { $in: ids } }, { sellerId: { $in: ids } }];
    }
  }
  return findOrders(filter, query);
};

const decideRefund = async (id: string, status: 'approved' | 'rejected') => {
  const order = await Order.findOne({ _id: id, 'refundRequest.status': 'requested' }).lean();
  if (!order) {
    throw new AppError(409, 'There is no open refund request for this order', ERROR_CODES.INVALID_TRANSITION);
  }

  if (status === 'approved') {
    const payment = await Payment.findOne({ orderId: id, status: 'paid' }).lean();
    if (!payment) {
      throw new AppError(409, 'No paid transaction was found for this order', ERROR_CODES.INVALID_TRANSITION);
    }
    try {
      await refundPayment(payment);
    } catch (error) {
      if (error instanceof AppError) throw error;
      console.error('Refund failed:', error instanceof Error ? error.message : error);
      throw new AppError(502, 'Stripe could not make the refund. Please try again.', ERROR_CODES.PAYMENT_GATEWAY_ERROR);
    }
  }

  await Order.updateOne({ _id: id }, { $set: { 'refundRequest.status': status } });
  await notify(status === 'approved' ? [order.sellerId] : [order.buyerId, order.sellerId], {
    type: 'order',
    title: `Refund ${status}`,
    message: `The refund request for "${order.listing.title}" was ${status}.`,
    link: orderLink(id),
  });
};

export const OrderService = { createOrder, getMyOrders, getOrder, updateStatus, requestRefund, getAdminOrders, decideRefund };
