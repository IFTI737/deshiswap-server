/** Only these listings may ever be shown to visitors. */
export const publicListingFilter = () => ({ status: 'approved', isDeleted: false, isHidden: false }) as const;
