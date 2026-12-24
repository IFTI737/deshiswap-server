import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { idParamSchema } from '../../utils/validation';
import { ReviewController } from './review.controller';
import { createReviewSchema, reviewsQuerySchema } from './review.validation';

const router = Router();
router.get('/testimonials', ReviewController.getTestimonials);
router.get('/me', authenticate, validateRequest({ query: zodValidator(reviewsQuerySchema) }), ReviewController.getMyReviews);
router.post(
  '/',
  authenticate,
  authorizeRoles(USER_ROLES.USER, USER_ROLES.SELLER),
  validateRequest({ body: zodValidator(createReviewSchema) }),
  ReviewController.createReview
);

const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));
adminRouter.get('/', validateRequest({ query: zodValidator(reviewsQuerySchema) }), ReviewController.getAllReviews);
adminRouter.delete('/:id', validateRequest({ params: zodValidator(idParamSchema) }), ReviewController.removeReview);

export const ReviewRoutes = router;
export const AdminReviewRoutes = adminRouter;
