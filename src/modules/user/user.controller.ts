import { catchAsync } from '../../utils/catchAsync';
import { currentUser, paramId, validBody, validQuery } from '../../utils/currentUser';
import { sendPaginated } from '../../utils/pagination';
import { sendResponse } from '../../utils/sendResponse';
import { UserService } from './user.service';

const getProfile = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'Profile loaded', data: await UserService.getProfile(currentUser(req).id) });
});

const updateProfile = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'Profile updated', data: await UserService.updateProfile(currentUser(req), validBody(req)) });
});

const getWishlist = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'Wishlist loaded', data: await UserService.getWishlist(currentUser(req).id) });
});

const addToWishlist = catchAsync(async (req, res) => {
  await UserService.addToWishlist(currentUser(req).id, paramId(req));
  sendResponse(res, { message: 'Saved to your wishlist', data: null });
});

const removeFromWishlist = catchAsync(async (req, res) => {
  await UserService.removeFromWishlist(currentUser(req).id, paramId(req));
  sendResponse(res, { message: 'Removed from your wishlist', data: null });
});

const getUsers = catchAsync(async (req, res) => {
  sendPaginated(res, 'Users loaded', await UserService.getUsers(validQuery(req)));
});

const getUserDetails = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'User loaded', data: await UserService.getUserDetails(paramId(req)) });
});

const setBanned = catchAsync(async (req, res) => {
  const { isBanned } = validBody<{ isBanned: boolean }>(req);
  await UserService.setBanned(paramId(req), isBanned);
  sendResponse(res, { message: isBanned ? 'Account banned' : 'Account unbanned', data: null });
});

const setSellerStatus = catchAsync(async (req, res) => {
  const { sellerStatus } = validBody<{ sellerStatus: 'approved' | 'suspended' }>(req);
  await UserService.setSellerStatus(paramId(req), sellerStatus, currentUser(req).id);
  sendResponse(res, { message: sellerStatus === 'approved' ? 'Seller approved' : 'Seller suspended', data: null });
});

export const UserController = {
  getProfile,
  updateProfile,
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  getUsers,
  getUserDetails,
  setBanned,
  setSellerStatus,
};
