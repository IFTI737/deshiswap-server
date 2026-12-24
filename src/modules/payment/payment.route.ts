import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { checkoutLimiter } from '../../middlewares/rateLimit';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { PaymentController } from './payment.controller';
import { callbackQuerySchema, createCheckoutSchema, paymentsQuerySchema } from './payment.validation';

// The webhook route is in app.ts, because it needs the raw request body.
const router = Router();
router.get(
  '/stripe/callback',
  validateRequest({ query: zodValidator(callbackQuerySchema) }),
  PaymentController.stripeCallback
);
router.post(
  '/checkout-sessions',
  authenticate,
  authorizeRoles(USER_ROLES.USER, USER_ROLES.SELLER),
  checkoutLimiter,
  validateRequest({ body: zodValidator(createCheckoutSchema) }),
  PaymentController.createCheckout
);
router.get('/me', authenticate, validateRequest({ query: zodValidator(paymentsQuerySchema) }), PaymentController.getMyPayments);

const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));
adminRouter.get('/', validateRequest({ query: zodValidator(paymentsQuerySchema) }), PaymentController.getAllPayments);

export const PaymentRoutes = router;
export const AdminPaymentRoutes = adminRouter;
