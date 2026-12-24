import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { idParamSchema } from '../../utils/validation';
import { UserController } from './user.controller';
import { banSchema, sellerStatusSchema, updateProfileSchema, usersQuerySchema } from './user.validation';

const params = zodValidator(idParamSchema);

// "me" always means the user inside the token, so nobody can ask for another profile.
const router = Router();
router.use(authenticate);
router.get('/me', UserController.getProfile);
router.patch('/me', validateRequest({ body: zodValidator(updateProfileSchema) }), UserController.updateProfile);
router.get('/me/wishlist', UserController.getWishlist);
router.put('/me/wishlist/:id', validateRequest({ params }), UserController.addToWishlist);
router.delete('/me/wishlist/:id', validateRequest({ params }), UserController.removeFromWishlist);

const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));
adminRouter.get('/', validateRequest({ query: zodValidator(usersQuerySchema) }), UserController.getUsers);
adminRouter.get('/:id', validateRequest({ params }), UserController.getUserDetails);
adminRouter.patch('/:id/ban', validateRequest({ params, body: zodValidator(banSchema) }), UserController.setBanned);
adminRouter.patch(
  '/:id/seller-status',
  validateRequest({ params, body: zodValidator(sellerStatusSchema) }),
  UserController.setSellerStatus
);

export const UserRoutes = router;
export const AdminUserRoutes = adminRouter;
