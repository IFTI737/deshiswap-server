import { catchAsync } from '../../utils/catchAsync';
import { currentUser, paramId, validBody, validQuery } from '../../utils/currentUser';
import { sendPaginated } from '../../utils/pagination';
import { sendResponse } from '../../utils/sendResponse';
import { OrderService } from './order.service';
import { OrderStatusInput } from './order.validation';

const createOrder = catchAsync(async (req, res) => {
  const order = await OrderService.createOrder(currentUser(req).id, validBody(req));
  sendResponse(res, { statusCode: 201, message: 'Order created', data: order });
});

const getMyOrders = catchAsync(async (req, res) => {
  sendPaginated(res, 'Orders loaded', await OrderService.getMyOrders(currentUser(req).id, validQuery(req)));
});

const getOrder = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'Order loaded', data: await OrderService.getOrder(currentUser(req), paramId(req)) });
});

const updateStatus = catchAsync(async (req, res) => {
  const { status } = validBody<{ status: OrderStatusInput }>(req);
  await OrderService.updateStatus(currentUser(req).id, paramId(req), status);
  sendResponse(res, { message: `Order marked as ${status}`, data: null });
});

const requestRefund = catchAsync(async (req, res) => {
  await OrderService.requestRefund(currentUser(req).id, paramId(req), validBody<{ reason: string }>(req).reason);
  sendResponse(res, { statusCode: 201, message: 'Refund request sent', data: null });
});

const getAdminOrders = catchAsync(async (req, res) => {
  sendPaginated(res, 'Orders loaded', await OrderService.getAdminOrders(validQuery(req)));
});

const decideRefund = catchAsync(async (req, res) => {
  const { status } = validBody<{ status: 'approved' | 'rejected' }>(req);
  await OrderService.decideRefund(paramId(req), status);
  sendResponse(res, { message: `Refund ${status}`, data: null });
});

export const OrderController = { createOrder, getMyOrders, getOrder, updateStatus, requestRefund, getAdminOrders, decideRefund };
