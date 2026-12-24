import { catchAsync } from '../../utils/catchAsync';
import { currentUser, paramId, validBody, validQuery } from '../../utils/currentUser';
import { sendPaginated } from '../../utils/pagination';
import { sendResponse } from '../../utils/sendResponse';
import { ListingService } from './listing.service';
import { ReviewListingInput } from './listing.validation';

const browseListings = catchAsync(async (req, res) => {
  sendPaginated(res, 'Listings loaded', await ListingService.browseListings(validQuery(req)));
});

const getPublicListing = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'Listing loaded', data: await ListingService.getPublicListing(paramId(req)) });
});

const addView = catchAsync(async (req, res) => {
  await ListingService.addView(paramId(req));
  sendResponse(res, { statusCode: 201, message: 'View counted', data: null });
});

const getSellerListings = catchAsync(async (req, res) => {
  sendPaginated(res, 'Listings loaded', await ListingService.getSellerListings(currentUser(req).id, validQuery(req)));
});

const getOwnListing = catchAsync(async (req, res) => {
  const listing = await ListingService.getOwnListing(currentUser(req).id, paramId(req));
  sendResponse(res, { message: 'Listing loaded', data: listing });
});

const createListing = catchAsync(async (req, res) => {
  const listing = await ListingService.createListing(currentUser(req).id, validBody(req));
  sendResponse(res, { statusCode: 201, message: 'Listing sent for approval', data: listing });
});

const updateListing = catchAsync(async (req, res) => {
  const listing = await ListingService.updateListing(currentUser(req).id, paramId(req), validBody(req));
  sendResponse(res, { message: 'Changes sent for approval', data: listing });
});

const deleteListing = catchAsync(async (req, res) => {
  await ListingService.deleteListing(currentUser(req).id, paramId(req));
  sendResponse(res, { message: 'Listing deleted', data: null });
});

const getAdminListings = catchAsync(async (req, res) => {
  sendPaginated(res, 'Listings loaded', await ListingService.getAdminListings(validQuery(req)));
});

const reviewListing = catchAsync(async (req, res) => {
  const input = validBody<ReviewListingInput>(req);
  await ListingService.reviewListing(paramId(req), input);
  sendResponse(res, { message: `Listing ${input.status}`, data: null });
});

const setFeatured = catchAsync(async (req, res) => {
  const { isFeatured } = validBody<{ isFeatured: boolean }>(req);
  await ListingService.setFeatured(paramId(req), isFeatured);
  sendResponse(res, { message: isFeatured ? 'Listing is now featured' : 'Listing is no longer featured', data: null });
});

const removeListing = catchAsync(async (req, res) => {
  await ListingService.removeListing(paramId(req));
  sendResponse(res, { message: 'Listing removed', data: null });
});

export const ListingController = {
  browseListings,
  getPublicListing,
  addView,
  getSellerListings,
  getOwnListing,
  createListing,
  updateListing,
  deleteListing,
  getAdminListings,
  reviewListing,
  setFeatured,
  removeListing,
};
