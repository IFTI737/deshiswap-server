import { model, Schema, Types } from 'mongoose';
import { SELLER_STATUSES, SellerStatus, USER_ROLES, UserRole } from '../../constants/roles';

/**
 * Better Auth (in the client project) creates these documents and stores the password
 * hash in its own "accounts" collection, so there is no password field here.
 */
export interface IUser {
  _id: Types.ObjectId;
  name: string;
  email: string;
  image?: string | null;
  phone?: string | null;
  address?: string | null;
  role: UserRole;
  sellerStatus?: SellerStatus | null;
  businessName?: string | null;
  businessDescription?: string | null;
  isBanned?: boolean;
  wishlist?: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    image: { type: String, default: null },
    phone: { type: String, default: null },
    address: { type: String, default: null },
    role: { type: String, enum: Object.values(USER_ROLES), required: true, default: USER_ROLES.USER },
    sellerStatus: { type: String, enum: [...SELLER_STATUSES, null], default: null },
    businessName: { type: String, default: null },
    businessDescription: { type: String, default: null },
    isBanned: { type: Boolean, default: false },
    wishlist: { type: [Schema.Types.ObjectId], ref: 'Listing', default: [] },
  },
  { collection: 'users', timestamps: true, versionKey: false }
);

userSchema.index({ role: 1, sellerStatus: 1, createdAt: -1 });

export const User = model<IUser>('User', userSchema);
