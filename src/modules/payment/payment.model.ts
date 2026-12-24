import { model, Schema, Types } from 'mongoose';

export const PAYMENT_RECORD_STATUSES = ['pending', 'paid', 'failed', 'refunded'] as const;
export type PaymentRecordStatus = (typeof PAYMENT_RECORD_STATUSES)[number];

export interface IPayment {
  _id: Types.ObjectId;
  orderId: Types.ObjectId;
  buyerId: Types.ObjectId;
  sellerId: Types.ObjectId;
  /** Our own unique id for this payment, shown to users. */
  transactionId: string;
  amount: number;
  method: 'stripe';
  status: PaymentRecordStatus;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  /** Money arrived but the order could not be fulfilled; it still has to go back. */
  needsRefund: boolean;
  /** The parts of Stripe's answer worth keeping. No card data is ever stored. */
  gatewayResponse?: Record<string, unknown> | null;
  paidAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    transactionId: { type: String, required: true, unique: true },
    amount: { type: Number, required: true, min: 1 },
    method: { type: String, enum: ['stripe'], default: 'stripe' },
    status: { type: String, enum: PAYMENT_RECORD_STATUSES, default: 'pending' },
    stripeSessionId: { type: String },
    stripePaymentIntentId: { type: String },
    needsRefund: { type: Boolean, default: false },
    gatewayResponse: { type: Schema.Types.Mixed, default: null },
    paidAt: { type: Date, default: null },
  },
  { collection: 'payments', timestamps: true, versionKey: false }
);

paymentSchema.index({ stripeSessionId: 1 }, { unique: true, sparse: true });
// The database itself refuses a second open checkout or a second success for one order.
paymentSchema.index({ orderId: 1, status: 1 }, { unique: true, partialFilterExpression: { status: { $in: ['pending', 'paid'] } } });
paymentSchema.index({ buyerId: 1, createdAt: -1 });
paymentSchema.index({ sellerId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });

export const Payment = model<IPayment>('Payment', paymentSchema);
