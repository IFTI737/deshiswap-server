import { model, Schema, Types } from 'mongoose';

export const ORDER_STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['unpaid', 'paid', 'failed', 'refunded'] as const;
export type OrderPaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface IOrder {
  _id: Types.ObjectId;
  buyerId: Types.ObjectId;
  sellerId: Types.ObjectId;
  listingId: Types.ObjectId;
  /** A copy of the product at the time of buying, so the order survives later edits or deletes. */
  listing: { title: string; image: string; condition: string };
  amount: number;
  status: OrderStatus;
  paymentStatus: OrderPaymentStatus;
  shippingAddress: { name: string; phone: string; address: string; city: string; note?: string };
  timeline: { status: OrderStatus; at: Date }[];
  refundRequest?: { status: 'requested' | 'approved' | 'rejected'; reason: string; requestedAt: Date } | null;
  createdAt: Date;
  updatedAt: Date;
}

const orderSchema = new Schema<IOrder>(
  {
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    listingId: { type: Schema.Types.ObjectId, ref: 'Listing', required: true },
    listing: {
      type: new Schema(
        {
          title: { type: String, required: true },
          image: { type: String, required: true },
          condition: { type: String, required: true },
        },
        { _id: false }
      ),
      required: true,
    },
    amount: { type: Number, required: true, min: 1 },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
    paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: 'unpaid' },
    shippingAddress: {
      type: new Schema(
        {
          name: { type: String, required: true },
          phone: { type: String, required: true },
          address: { type: String, required: true },
          city: { type: String, required: true },
          note: { type: String, default: '' },
        },
        { _id: false }
      ),
      required: true,
    },
    timeline: {
      type: [
        new Schema({ status: { type: String, enum: ORDER_STATUSES, required: true }, at: { type: Date, required: true } }, { _id: false }),
      ],
      default: [],
    },
    refundRequest: {
      type: new Schema(
        {
          status: { type: String, enum: ['requested', 'approved', 'rejected'], required: true },
          reason: { type: String, required: true },
          requestedAt: { type: Date, required: true },
        },
        { _id: false }
      ),
      default: null,
    },
  },
  { collection: 'orders', timestamps: true, versionKey: false }
);

orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ sellerId: 1, createdAt: -1 });
orderSchema.index({ createdAt: -1 });
// One unpaid order per buyer and product; pressing Buy Now again reuses it.
orderSchema.index({ buyerId: 1, listingId: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });
// A product can only be sold once at a time.
orderSchema.index(
  { listingId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['confirmed', 'shipped', 'delivered'] } } }
);

export const Order = model<IOrder>('Order', orderSchema);
