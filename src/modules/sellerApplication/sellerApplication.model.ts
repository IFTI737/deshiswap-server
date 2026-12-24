import { model, Schema, Types } from 'mongoose';

export interface ISellerApplication {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  businessName: string;
  businessDescription: string;
  /**
   * Photo or PDF of the NID. It is personal, so it is kept in the database and only sent
   * to its owner and to admins. It is never uploaded to a public image host.
   */
  nidOrDocument?: { data: Buffer; contentType: string } | null;
  hasDocument: boolean;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string | null;
  reviewedBy?: Types.ObjectId | null;
  reviewedAt?: Date | null;
  createdAt: Date;
}

const sellerApplicationSchema = new Schema<ISellerApplication>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    businessName: { type: String, required: true, trim: true },
    businessDescription: { type: String, required: true, trim: true },
    nidOrDocument: {
      type: new Schema({ data: { type: Buffer, required: true }, contentType: { type: String, required: true } }, { _id: false }),
      default: null,
      select: false,
    },
    hasDocument: { type: Boolean, default: false },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    rejectionReason: { type: String, default: null },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { collection: 'sellerApplications', timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

sellerApplicationSchema.index({ status: 1, createdAt: -1 });
// A user can have only one open application.
sellerApplicationSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { status: 'pending' } });

export const SellerApplication = model<ISellerApplication>('SellerApplication', sellerApplicationSchema);
