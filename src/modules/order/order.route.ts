import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { idParamSchema } from '../../utils/validation';
import { OrderController } from './order.controller';
import {
  adminOrdersQuerySchema,
  createOrderSchema,
  myOrdersQuerySchema,
  refundDecisionSchema,
  refundRequestSchema,
  updateOrderStatusSchema,
} from './order.validation';

const params = zodValidator(idParamSchema);
const buyersAndSellers = authorizeRoles(USER_ROLES.USER, USER_ROLES.SELLER);

const router = Router();
router.use(authenticate);
router.get('/', validateRequest({ query: zodValidator(myOrdersQuerySchema) }), OrderController.getMyOrders);
router.post('/', buyersAndSellers, validateRequest({ body: zodValidator(createOrderSchema) }), OrderController.createOrder);
router.get('/:id', validateRequest({ params }), OrderController.getOrder);
router.patch(
  '/:id/status',
  buyersAndSellers,
  validateRequest({ params, body: zodValidator(updateOrderStatusSchema) }),
  OrderController.updateStatus
);
router.post(
  '/:id/refund-request',
  buyersAndSellers,
  validateRequest({ params, body: zodValidator(refundRequestSchema) }),
  OrderController.requestRefund
);

const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));
adminRouter.get('/', validateRequest({ query: zodValidator(adminOrdersQuerySchema) }), OrderController.getAdminOrders);
adminRouter.patch(
  '/:id/refund-request',
  validateRequest({ params, body: zodValidator(refundDecisionSchema) }),
  OrderController.decideRefund
);

export const OrderRoutes = router;
export const AdminOrderRoutes = adminRouter;
