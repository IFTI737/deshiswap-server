import { SellerStatus, UserRole } from '../constants/roles';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  sellerStatus: SellerStatus | null;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      validated?: { params?: unknown; query?: unknown; body?: unknown };
      user?: AuthenticatedUser;
    }
  }
}

export {};
