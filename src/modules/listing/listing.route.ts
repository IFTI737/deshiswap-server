import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles, requireApprovedSeller } from '../../middlewares/authorizeRoles';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { idParamSchema } from '../../utils/validation';
import { ListingController } from './listing.controller';
import {
  adminListingsSchema,
  browseListingsSchema,
  createListingSchema,
  featureListingSchema,
  reviewListingSchema,
  sellerListingsSchema,
  updateListingSchema,
} from './listing.validation';

const params = zodValidator(idParamSchema);

// /listings: open to every visitor
const publicRouter = Router();
publicRouter.get('/', validateRequest({ query: zodValidator(browseListingsSchema) }), ListingController.browseListings);
publicRouter.get('/:id', validateRequest({ params }), ListingController.getPublicListing);
publicRouter.post('/:id/views', validateRequest({ params }), ListingController.addView);

// /seller/listings: approved sellers, own listings only
const sellerRouter = Router();
sellerRouter.use(authenticate, requireApprovedSeller);
sellerRouter.get('/', validateRequest({ query: zodValidator(sellerListingsSchema) }), ListingController.getSellerListings);
sellerRouter.post('/', validateRequest({ body: zodValidator(createListingSchema) }), ListingController.createListing);
sellerRouter.get('/:id', validateRequest({ params }), ListingController.getOwnListing);
sellerRouter.patch(
  '/:id',
  validateRequest({ params, body: zodValidator(updateListingSchema) }),
  ListingController.updateListing
);
sellerRouter.delete('/:id', validateRequest({ params }), ListingController.deleteListing);

// /admin/listings
const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));
adminRouter.get('/', validateRequest({ query: zodValidator(adminListingsSchema) }), ListingController.getAdminListings);
adminRouter.patch(
  '/:id/status',
  validateRequest({ params, body: zodValidator(reviewListingSchema) }),
  ListingController.reviewListing
);
adminRouter.patch(
  '/:id/featured',
  validateRequest({ params, body: zodValidator(featureListingSchema) }),
  ListingController.setFeatured
);
adminRouter.delete('/:id', validateRequest({ params }), ListingController.removeListing);

export const ListingRoutes = publicRouter;
export const SellerListingRoutes = sellerRouter;
export const AdminListingRoutes = adminRouter;
