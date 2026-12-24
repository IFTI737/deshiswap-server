import { catchAsync } from '../../utils/catchAsync';
import { currentUser, paramId, validBody, validQuery } from '../../utils/currentUser';
import { sendPaginated } from '../../utils/pagination';
import { sendResponse } from '../../utils/sendResponse';
import { SellerApplicationService } from './sellerApplication.service';
import { ReviewApplicationInput } from './sellerApplication.validation';

const apply = catchAsync(async (req, res) => {
  const application = await SellerApplicationService.apply(currentUser(req), validBody(req), req.file);
  sendResponse(res, { statusCode: 201, message: 'Application sent for review', data: application });
});

const getMine = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'Application loaded', data: await SellerApplicationService.getMine(currentUser(req).id) });
});

const getAll = catchAsync(async (req, res) => {
  sendPaginated(res, 'Applications loaded', await SellerApplicationService.getAll(validQuery(req)));
});

const getDocument = catchAsync(async (req, res) => {
  const document = await SellerApplicationService.getDocument(paramId(req));
  res.set({ 'Content-Type': document.contentType, 'Cache-Control': 'private, no-store' }).send(document.data);
});

const review = catchAsync(async (req, res) => {
  const input = validBody<ReviewApplicationInput>(req);
  await SellerApplicationService.review(paramId(req), currentUser(req).id, input);
  sendResponse(res, { message: `Application ${input.status}`, data: null });
});

export const SellerApplicationController = { apply, getMine, getAll, getDocument, review };
