export const USER_ROLES = {
  ADMIN: 'admin',
  USER: 'user',
  SELLER: 'seller',
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

/** "suspended" is set by an admin on a seller who was approved before. */
export const SELLER_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export type SellerStatus = (typeof SELLER_STATUSES)[number];
