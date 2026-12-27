import { model, Schema, Types } from 'mongoose';

export const LISTING_CONDITIONS = ['new', 'like-new', 'used', 'refurbished'] as const;
export type ListingCondition = (typeof LISTING_CONDITIONS)[number];

/** "approved" is a live listing. The dashboards show it as "Active". */
export const LISTING_STATUSES = ['pending', 'approved', 'rejected', 'sold'] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export interface IListing {
  _id: Types.ObjectId;
  title: string;
  description: string;
  images: string[];
  price: number;
  categoryId: Types.ObjectId;
  condition: ListingCondition;
  location: string;
  sellerId: Types.ObjectId;
  status: ListingStatus;
  rejectionReason?: string | null;
  isFeatured: boolean;
  views: number;
  /** Price buyers saw when the listing was last approved; used for price drop alerts. */
  lastApprovedPrice?: number | null;
  /** While one buyer is paying, nobody else can start buying the same product. */
  reservedBy?: Types.ObjectId | null;
  reservedUntil?: Date | null;
  /** True while the seller is banned or suspended. */
  isHidden: boolean;
  /** Deleted listings stay in the database so old orders keep working. */
  isDeleted: boolean;
  /** Meaning of the title and description as numbers, used by the AI assistant. Never sent to visitors. */
  embedding?: number[];
  /** Shows which text and model the embedding was made from. */
  embeddingHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const listingSchema = new Schema<IListing>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    images: { type: [String], required: true },
    price: { type: Number, required: true, min: 1 },
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    condition: { type: String, enum: LISTING_CONDITIONS, required: true },
    location: { type: String, required: true, trim: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: LISTING_STATUSES, default: 'pending' },
    rejectionReason: { type: String, default: null },
    isFeatured: { type: Boolean, default: false },
    views: { type: Number, default: 0 },
    lastApprovedPrice: { type: Number, default: null },
    reservedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reservedUntil: { type: Date, default: null },
    isHidden: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false },
    embedding: { type: [Number], default: undefined, select: false },
    embeddingHash: { type: String, select: false },
  },
  { collection: 'listings', timestamps: true, versionKey: false }
);

listingSchema.index({ status: 1, isDeleted: 1, isHidden: 1, createdAt: -1 });
listingSchema.index({ status: 1, categoryId: 1, price: 1 });
listingSchema.index({ sellerId: 1, createdAt: -1 });

export const Listing = model<IListing>('Listing', listingSchema);
