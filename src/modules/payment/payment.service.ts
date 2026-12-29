import crypto from 'node:crypto';
import { QueryFilter } from 'mongoose';
import env from '../../config/env';
import { getStripe } from '../../config/stripe';
import { ERROR_CODES } from '../../constants/errorCodes';
import { AppError } from '../../utils/AppError';
import { buildPagination, searchRegex, skipFor } from '../../utils/pagination';
import { publicListingFilter } from '../listing/listing.filter';
import { Listing } from '../listing/listing.model';
import { Order } from '../order/order.model';
import { IPayment, Payment } from './payment.model';
import { releaseReservation, settlePaid, settleUnpaid } from './payment.settle';
import { PaymentsQuery } from './payment.validation';

// Stripe's shortest checkout is 30 minutes. The reservation lasts a little longer, so a
// buyer can never pay for a product that was already offered to someone else.
const CHECKOUT_MINUTES = 31;
const RESERVATION_MINUTES = 36;
const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000);

const isDuplicateKeyError = (error: unknown): boolean => (error as { code?: number } | null)?.code === 11000;

const alreadyPaid = () => new AppError(409, 'This order is already paid', ERROR_CODES.INVALID_TRANSITION);

/** Reads a checkout from Stripe and brings our records in line with it. */
const syncCheckout = async (sessionId: string) => {
  const session = await getStripe().checkout.sessions.retrieve(sessionId);
  if (session.payment_status === 'paid') await settlePaid(session);
  else if (session.status === 'expired') await settleUnpaid(session);
  return session;
};

/** Finds a checkout the buyer already opened. Returns its link when it can still be paid. */
const resumeCheckout = async (orderId: string): Promise<string | null> => {
  const open = await Payment.findOne({ orderId, status: 'pending' }).lean();
  if (!open) return null;

  if (!open.stripeSessionId) {
    // Another request is creating it right now, or one stopped half way.
    if (Date.now() - open.createdAt.getTime() < 60_000) {
      throw new AppError(409, 'Your checkout is opening. Please wait a moment.', ERROR_CODES.INVALID_TRANSITION);
    }
    await Payment.updateOne({ _id: open._id, status: 'pending' }, { $set: { status: 'failed' } });
    return null;
  }

  const session = await syncCheckout(open.stripeSessionId);
  if (session.payment_status === 'paid') throw alreadyPaid();
  if (session.status === 'complete') {
    throw new AppError(409, 'Your payment is still being processed', ERROR_CODES.INVALID_TRANSITION);
  }
  return session.status === 'open' ? session.url : null;
};

const createCheckout = async (orderId: string, buyer: { id: string; email: string }): Promise<{ url: string }> => {
  const order = await Order.findOne({ _id: orderId, buyerId: buyer.id }).lean();
  if (!order) {
    throw new AppError(404, 'Order not found', ERROR_CODES.NOT_FOUND);
  }
  if (order.paymentStatus === 'paid') throw alreadyPaid();
  if (order.status !== 'pending') {
    throw new AppError(409, 'This order cannot be paid any more', ERROR_CODES.INVALID_TRANSITION);
  }

  const stripe = getStripe();
  const openUrl = await resumeCheckout(orderId);
  if (openUrl) return { url: openUrl };

  const listing = await Listing.findOneAndUpdate(
    {
      _id: order.listingId,
      ...publicListingFilter(),
      $or: [{ reservedUntil: null }, { reservedUntil: { $lte: new Date() } }, { reservedBy: order.buyerId }],
    },
    { $set: { reservedBy: order.buyerId, reservedUntil: minutesFromNow(RESERVATION_MINUTES) } },
    { returnDocument: 'after' }
  ).lean();
  if (!listing) {
    throw new AppError(
      409,
      'This product was sold, removed, or is being bought by someone else right now',
      ERROR_CODES.LISTING_UNAVAILABLE
    );
  }

  let payment: IPayment;
  try {
    // The amount comes from the listing in the database, never from the browser.
    payment = await Payment.create({
      orderId: order._id,
      buyerId: order.buyerId,
      sellerId: order.sellerId,
      transactionId: `DSW-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      amount: listing.price,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(409, 'Your checkout is opening. Please wait a moment.', ERROR_CODES.INVALID_TRANSITION);
    }
    throw error;
  }

  try {
    await Order.updateOne(
      { _id: order._id, status: 'pending' },
      {
        $set: {
          amount: listing.price,
          paymentStatus: 'unpaid',
          listing: { title: listing.title, image: listing.images[0], condition: listing.condition },
        },
      }
    );

    const metadata = { paymentId: payment._id.toString(), orderId };
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      adaptive_pricing: { enabled: false },
      // The name and color on Stripe's page. Set here, so other projects in the same Stripe account keep their own.
      branding_settings: { display_name: 'DeshiSwap', button_color: '#0d5c46', border_style: 'rounded' },
      customer_email: buyer.email,
      client_reference_id: payment.transactionId,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'bdt',
            unit_amount: listing.price * 100,
            product_data: { name: listing.title, images: [listing.images[0]] },
          },
        },
      ],
      metadata,
      payment_intent_data: { metadata },
      expires_at: Math.floor(minutesFromNow(CHECKOUT_MINUTES).getTime() / 1000),
      success_url: `${env.SERVER_URL}/api/v1/payments/stripe/callback?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${env.CLIENT_URL[0]}/payment/cancel?order=${orderId}`,
    });
    if (!session.url) throw new Error('Stripe returned no checkout link');

    await Payment.updateOne({ _id: payment._id }, { $set: { stripeSessionId: session.id } });
    return { url: session.url };
  } catch (error) {
    await Payment.updateOne({ _id: payment._id, status: 'pending' }, { $set: { status: 'failed' } });
    await releaseReservation(order.listingId, order.buyerId);
    console.error('Stripe checkout failed:', error instanceof Error ? error.message : error);
    throw new AppError(502, 'Payment could not be started. Please try again.', ERROR_CODES.PAYMENT_GATEWAY_ERROR);
  }
};

/** Used when a buyer cancels an unpaid order: closes the open checkout at Stripe first. */
const closeCheckout = async (orderId: string): Promise<void> => {
  const open = await Payment.findOne({ orderId, status: 'pending', stripeSessionId: { $type: 'string' } }).lean();
  if (!open?.stripeSessionId) return;

  const session = await syncCheckout(open.stripeSessionId);
  if (session.payment_status === 'paid') throw alreadyPaid();
  if (session.status === 'open') {
    await settleUnpaid(await getStripe().checkout.sessions.expire(open.stripeSessionId));
  }
};

const findPayments = async (filter: QueryFilter<IPayment>, query: PaymentsQuery) => {
  if (query.status) filter.status = query.status;
  if (query.search) filter.transactionId = searchRegex(query.search);

  const [data, total] = await Promise.all([
    Payment.find(filter)
      .select('orderId buyerId sellerId transactionId amount method status needsRefund createdAt paidAt')
      .sort({ createdAt: -1, _id: -1 })
      .skip(skipFor(query))
      .limit(query.limit)
      .populate('orderId', 'listing.title')
      .populate('buyerId', 'name')
      .populate('sellerId', 'name businessName')
      .lean(),
    Payment.countDocuments(filter),
  ]);
  return { data, pagination: buildPagination(query, total) };
};

/** A buyer sees every attempt; a seller only sees money that really arrived. */
const getMyPayments = (userId: string, query: PaymentsQuery) =>
  findPayments(
    query.as === 'seller' ? { sellerId: userId, status: { $in: ['paid', 'refunded'] } } : { buyerId: userId },
    query.as === 'seller' && query.status && !['paid', 'refunded'].includes(query.status) ? { ...query, status: undefined } : query
  );

const getAllPayments = async (query: PaymentsQuery) => {
  const [list, [revenue]] = await Promise.all([
    findPayments({}, query),
    Payment.aggregate<{ total: number; count: number }>([
      { $match: { status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
      { $project: { _id: 0 } },
    ]),
  ]);
  return { ...list, summary: { revenue: revenue?.total ?? 0, paidCount: revenue?.count ?? 0 } };
};

export const PaymentService = { createCheckout, closeCheckout, syncCheckout, getMyPayments, getAllPayments };
