import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles } from '../../middlewares/authorizeRoles';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { idParamSchema } from '../../utils/validation';
import { CategoryController } from './category.controller';
import { createCategorySchema, updateCategorySchema } from './category.validation';

const publicRouter = Router();
publicRouter.get('/', CategoryController.getActiveCategories);

const adminRouter = Router();
adminRouter.use(authenticate, authorizeRoles(USER_ROLES.ADMIN));
adminRouter.get('/', CategoryController.getAllCategories);
adminRouter.post('/', validateRequest({ body: zodValidator(createCategorySchema) }), CategoryController.createCategory);
adminRouter.patch(
  '/:id',
  validateRequest({ params: zodValidator(idParamSchema), body: zodValidator(updateCategorySchema) }),
  CategoryController.updateCategory
);
adminRouter.delete('/:id', validateRequest({ params: zodValidator(idParamSchema) }), CategoryController.deleteCategory);

export const CategoryRoutes = publicRouter;
export const AdminCategoryRoutes = adminRouter;
