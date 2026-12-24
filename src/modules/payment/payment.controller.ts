import { Request, Response } from 'express';
import env from '../../config/env';
import { getStripe } from '../../config/stripe';
import { catchAsync } from '../../utils/catchAsync';
import { currentUser, validBody, validQuery } from '../../utils/currentUser';
import { sendPaginated } from '../../utils/pagination';
import { sendResponse } from '../../utils/sendResponse';
import { PaymentService } from './payment.service';
import { settlePaid, settleUnpaid } from './payment.settle';

const createCheckout = catchAsync(async (req, res) => {
  const { orderId } = validBody<{ orderId: string }>(req);
  const data = await PaymentService.createCheckout(orderId, currentUser(req));
  sendResponse(res, { statusCode: 201, message: 'Checkout created', data });
});

/**
 * Stripe sends the buyer's browser here after paying. The session is read back from Stripe,
 * so opening this link by hand cannot mark anything as paid.
 */
const stripeCallback = catchAsync(async (req, res) => {
  const { session_id } = validQuery<{ session_id: string }>(req);
  const client = env.CLIENT_URL[0];

  try {
    const session = await PaymentService.syncCheckout(session_id);
    const orderId = encodeURIComponent(session.metadata?.orderId ?? '');
    const page = session.payment_status === 'paid' ? 'success' : 'cancel';
    res.redirect(303, `${client}/payment/${page}?order=${orderId}`);
  } catch (error) {
    // The webhook will still record the payment, so send the buyer to a page that says so.
    console.error('Payment callback failed:', error instanceof Error ? error.message : error);
    res.redirect(303, `${client}/payment/success`);
  }
});

/** Works even when the buyer closes the browser before coming back. */
const stripeWebhook = async (req: Request, res: Response): Promise<void> => {
  if (!env.STRIPE_WEBHOOK_SECRET) {
    res.status(503).json({ success: false, message: 'Webhook is not set up yet' });
    return;
  }

  let event;
  try {
    event = getStripe().webhooks.constructEvent(req.body, req.header('stripe-signature') ?? '', env.STRIPE_WEBHOOK_SECRET);
  } catch {
    res.status(400).json({ success: false, message: 'Invalid signature' });
    return;
  }

  // An error below becomes a 500, which makes Stripe send the event again later.
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      await settlePaid(event.data.object);
      break;
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired':
      await settleUnpaid(event.data.object);
      break;
  }
  res.json({ received: true });
};

const getMyPayments = catchAsync(async (req, res) => {
  sendPaginated(res, 'Payments loaded', await PaymentService.getMyPayments(currentUser(req).id, validQuery(req)));
});

const getAllPayments = catchAsync(async (req, res) => {
  sendPaginated(res, 'Payments loaded', await PaymentService.getAllPayments(validQuery(req)));
});

export const PaymentController = { createCheckout, stripeCallback, stripeWebhook, getMyPayments, getAllPayments };
