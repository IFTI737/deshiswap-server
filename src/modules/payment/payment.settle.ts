import mongoose, { Types } from 'mongoose';
import type Stripe from 'stripe';
import { getStripe } from '../../config/stripe';
import { Listing } from '../listing/listing.model';
import { notify } from '../notification/notification.service';
import { IOrder, Order } from '../order/order.model';
import { IPayment, Payment } from './payment.model';

/**
 * Everything that changes a payment after Stripe reports a result. Only call these with
 * a session read from Stripe (its API or a signed webhook), never with browser input.
 * Each function is safe to run again for the same payment.
 */

const money = (amount: number) => `BDT ${amount.toLocaleString('en-US')}`;

const summarize = (session: Stripe.Checkout.Session) => ({
  sessionId: session.id,
  sessionStatus: session.status,
  paymentStatus: session.payment_status,
  amountTotal: session.amount_total,
  currency: session.currency,
});

const findPayment = (session: Stripe.Checkout.Session) =>
  Payment.findOne({ _id: session.metadata?.paymentId, stripeSessionId: { $in: [session.id, null] } });

/** Sends the money back through Stripe, then updates our records. */
export const refundPayment = async (payment: IPayment): Promise<void> => {
  await getStripe().refunds.create(
    { payment_intent: payment.stripePaymentIntentId },
    { idempotencyKey: `refund-${payment._id.toString()}` }
  );

  await mongoose.connection.transaction(async (session) => {
    await Payment.updateOne({ _id: payment._id }, { $set: { status: 'refunded', needsRefund: false } }, { session });

    const before = await Order.findOneAndUpdate(
      { _id: payment.orderId, status: { $ne: 'refunded' } },
      {
        $set: { status: 'refunded', paymentStatus: 'refunded' },
        $push: { timeline: { status: 'refunded', at: new Date() } },
      },
      { session, returnDocument: 'before' }
    ).lean();

    // The product never left the seller, so it can be sold again.
    if (before?.status === 'confirmed') {
      await Listing.updateOne({ _id: before.listingId, status: 'sold' }, { $set: { status: 'approved' } }, { session });
    }
  });

  await notify(payment.buyerId, {
    type: 'payment',
    title: 'Money refunded',
    message: `${money(payment.amount)} was sent back to your card. Banks can take a few days to show it.`,
    link: `/orders/${payment.orderId.toString()}`,
  });
};

export const settlePaid = async (checkout: Stripe.Checkout.Session): Promise<void> => {
  const payment = await findPayment(checkout);
  if (!payment || checkout.payment_status !== 'paid') {
    return;
  }

  const paymentIntentId =
    typeof checkout.payment_intent === 'string' ? checkout.payment_intent : checkout.payment_intent?.id;
  const amountMatches = checkout.currency === 'bdt' && checkout.amount_total === payment.amount * 100;

  let confirmedOrder: IOrder | null = null;

  // Payment, order and listing change together or not at all.
  await mongoose.connection.transaction(async (session) => {
    confirmedOrder = null;

    const claimed = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: ['pending', 'failed'] } },
      {
        $set: {
          status: 'paid',
          paidAt: new Date(),
          stripeSessionId: checkout.id,
          stripePaymentIntentId: paymentIntentId,
          gatewayResponse: summarize(checkout),
        },
      },
      { session }
    );
    // The webhook and the return page both report a payment. The second one stops here.
    if (!claimed) return;

    const order = await Order.findOne({ _id: payment.orderId, status: 'pending' }).session(session).lean();
    const listing =
      order && amountMatches
        ? await Listing.findOneAndUpdate(
            { _id: order.listingId, status: 'approved', isDeleted: false },
            { $set: { status: 'sold', isFeatured: false, reservedBy: null, reservedUntil: null } },
            { session }
          )
        : null;

    if (!order || !listing) {
      await Payment.updateOne({ _id: payment._id }, { $set: { needsRefund: true } }, { session });
      await Order.updateOne({ _id: payment.orderId }, { $set: { paymentStatus: 'paid' } }, { session });
      return;
    }

    await Order.updateOne(
      { _id: order._id },
      {
        $set: { status: 'confirmed', paymentStatus: 'paid' },
        $push: { timeline: { status: 'confirmed', at: new Date() } },
      },
      { session }
    );
    // Other buyers who never finished paying for this product.
    await Order.updateMany(
      { listingId: order.listingId, status: 'pending' },
      { $set: { status: 'cancelled' }, $push: { timeline: { status: 'cancelled', at: new Date() } } },
      { session }
    );
    confirmedOrder = order;
  });

  const order = confirmedOrder as IOrder | null;
  if (order) {
    await Promise.all([
      notify(order.sellerId, {
        type: 'order',
        title: 'New order',
        message: `"${order.listing.title}" was sold for ${money(order.amount)}. Please ship it soon.`,
        link: `/orders/${order._id.toString()}`,
      }),
      notify(order.buyerId, {
        type: 'payment',
        title: 'Payment successful',
        message: `We received ${money(order.amount)} for "${order.listing.title}".`,
        link: `/orders/${order._id.toString()}`,
      }),
    ]);
    return;
  }

  // Also reached when Stripe repeats an event after a refund attempt failed.
  const refundable = await Payment.findOne({ _id: payment._id, status: 'paid', needsRefund: true }).lean();
  if (refundable) {
    await refundPayment(refundable);
  }
};

/** Lets other buyers buy the product again. */
export const releaseReservation = (listingId: Types.ObjectId, buyerId: Types.ObjectId) =>
  Listing.updateOne({ _id: listingId, reservedBy: buyerId }, { $set: { reservedBy: null, reservedUntil: null } });

/** The checkout expired or the card failed for good. The buyer can try again from the order page. */
export const settleUnpaid = async (checkout: Stripe.Checkout.Session): Promise<void> => {
  const payment = await findPayment(checkout);
  const updated =
    payment &&
    (await Payment.findOneAndUpdate(
      { _id: payment._id, status: 'pending' },
      { $set: { status: 'failed', gatewayResponse: summarize(checkout) } }
    ));
  if (!updated) return;

  const order = await Order.findOneAndUpdate({ _id: updated.orderId, status: 'pending' }, { $set: { paymentStatus: 'failed' } });
  if (order) {
    await releaseReservation(order.listingId, order.buyerId);
  }
};
