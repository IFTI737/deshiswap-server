import { ERROR_CODES } from '../../constants/errorCodes';
import { AppError } from '../../utils/AppError';
import { Listing } from '../listing/listing.model';
import { publicListingFilter } from '../listing/listing.filter';
import { Category } from './category.model';
import { CreateCategoryInput, UpdateCategoryInput } from './category.validation';

const toSlug = (name: string): string =>
  name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const withListingCount = (listingMatch: Record<string, unknown>) => [
  {
    $lookup: {
      from: 'listings',
      localField: '_id',
      foreignField: 'categoryId',
      pipeline: [{ $match: listingMatch }, { $count: 'total' }],
      as: 'listings',
    },
  },
  { $set: { listingCount: { $ifNull: [{ $first: '$listings.total' }, 0] } } },
  { $unset: 'listings' },
];

/** Active categories with the number of listings a visitor can really see. */
const getActiveCategories = () =>
  Category.aggregate([
    { $match: { isActive: true } },
    ...withListingCount(publicListingFilter()),
    { $sort: { listingCount: -1, name: 1 } },
  ]);

const getAllCategories = () =>
  Category.aggregate([...withListingCount({ isDeleted: false }), { $sort: { name: 1 } }]);

const createCategory = (input: CreateCategoryInput) => Category.create({ ...input, slug: toSlug(input.name) });

const updateCategory = async (id: string, input: UpdateCategoryInput) => {
  const category = await Category.findByIdAndUpdate(
    id,
    { $set: { ...input, ...(input.name ? { slug: toSlug(input.name) } : {}) } },
    { returnDocument: 'after', runValidators: true }
  );
  if (!category) {
    throw new AppError(404, 'Category not found', ERROR_CODES.NOT_FOUND);
  }
  return category;
};

const deleteCategory = async (id: string) => {
  const attached = await Listing.countDocuments({ categoryId: id, isDeleted: false });
  if (attached > 0) {
    throw new AppError(
      409,
      `This category has ${attached} listing${attached === 1 ? '' : 's'}. Turn it off instead of deleting it.`,
      ERROR_CODES.INVALID_TRANSITION
    );
  }

  const category = await Category.findByIdAndDelete(id);
  if (!category) {
    throw new AppError(404, 'Category not found', ERROR_CODES.NOT_FOUND);
  }
};

export const CategoryService = {
  getActiveCategories,
  getAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
};
