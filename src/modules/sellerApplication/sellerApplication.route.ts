import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { uploadLimiter } from '../../middlewares/rateLimit';
import { singleFile } from '../../middlewares/singleFile';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { idParamSchema } from '../../utils/validation';
import { SellerApplicationController } from './sellerApplication.controller';
import { applicationsQuerySchema, applySchema, reviewApplicationSchema } from './sellerApplication.validation';

const params = zodValidator(idParamSchema);

const router = Router();
router.use(authenticate);
router.get('/me', SellerApplicationController.getMine);
router.post(
  '/',
  authorizeRoles(USER_ROLES.USER, USER_ROLES.SELLER),
  uploadLimiter,
  singleFile({
    maxMb: 2,
    types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    typeMessage: 'The document must be a JPG, PNG, WebP or PDF file',
  }),
  validateRequest({ body: zodValidator(applySchema) }),
  SellerApplicationController.apply
);

const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));
adminRouter.get('/', validateRequest({ query: zodValidator(applicationsQuerySchema) }), SellerApplicationController.getAll);
adminRouter.get('/:id/document', validateRequest({ params }), SellerApplicationController.getDocument);
adminRouter.patch(
  '/:id/status',
  validateRequest({ params, body: zodValidator(reviewApplicationSchema) }),
  SellerApplicationController.review
);

export const SellerApplicationRoutes = router;
export const AdminSellerApplicationRoutes = adminRouter;
