import { catchAsync } from '../../utils/catchAsync';
import { paramId, validBody } from '../../utils/currentUser';
import { sendResponse } from '../../utils/sendResponse';
import { CategoryService } from './category.service';

const getActiveCategories = catchAsync(async (_req, res) => {
  sendResponse(res, { message: 'Categories loaded', data: await CategoryService.getActiveCategories() });
});

const getAllCategories = catchAsync(async (_req, res) => {
  sendResponse(res, { message: 'Categories loaded', data: await CategoryService.getAllCategories() });
});

const createCategory = catchAsync(async (req, res) => {
  const category = await CategoryService.createCategory(validBody(req));
  sendResponse(res, { statusCode: 201, message: 'Category created', data: category });
});

const updateCategory = catchAsync(async (req, res) => {
  const category = await CategoryService.updateCategory(paramId(req), validBody(req));
  sendResponse(res, { message: 'Category updated', data: category });
});

const deleteCategory = catchAsync(async (req, res) => {
  await CategoryService.deleteCategory(paramId(req));
  sendResponse(res, { message: 'Category deleted', data: null });
});

export const CategoryController = {
  getActiveCategories,
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
