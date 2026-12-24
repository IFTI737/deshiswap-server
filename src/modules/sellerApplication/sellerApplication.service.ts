import mongoose from 'mongoose';
import { ERROR_CODES } from '../../constants/errorCodes';
import { USER_ROLES } from '../../constants/roles';
import { AuthenticatedUser } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { buildPagination, skipFor } from '../../utils/pagination';
import { notify } from '../notification/notification.service';
import { User } from '../user/user.model';
import { SellerApplication } from './sellerApplication.model';
import { ApplicationsQuery, ApplyInput, ReviewApplicationInput } from './sellerApplication.validation';

type UploadedFile = { buffer: Buffer; mimetype: string };

/**
 * One request covers three cases: a buyer who wants to sell, a new seller who still has to
 * add a document, and a rejected applicant who tries again.
 */
const apply = async (user: AuthenticatedUser, input: ApplyInput, file?: UploadedFile) => {
  if (user.sellerStatus === 'approved' || user.sellerStatus === 'suspended') {
    throw new AppError(409, 'You already have a seller account', ERROR_CODES.INVALID_TRANSITION);
  }

  const pending = await SellerApplication.findOne({ userId: user.id, status: 'pending' }).select('hasDocument').lean();
  if (!file && !pending?.hasDocument) {
    throw new AppError(400, 'Add a photo or PDF of your NID', ERROR_CODES.VALIDATION_ERROR);
  }

  const application = await SellerApplication.findOneAndUpdate(
    { userId: user.id, status: 'pending' },
    {
      $set: {
        ...input,
        ...(file ? { nidOrDocument: { data: file.buffer, contentType: file.mimetype }, hasDocument: true } : {}),
      },
    },
    { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true, projection: { nidOrDocument: 0 } }
  ).lean();

  // Someone who registered as a seller waits again; a buyer stays a buyer until approval.
  await User.updateOne(
    { _id: user.id },
    { $set: { ...input, ...(user.role === USER_ROLES.SELLER ? { sellerStatus: 'pending' } : {}) } }
  );
  return application;
};

const getMine = (userId: string) => SellerApplication.findOne({ userId }).sort({ createdAt: -1 }).lean();

const getAll = async (query: ApplicationsQuery) => {
  const filter = query.status ? { status: query.status } : {};
  const [data, total] = await Promise.all([
    SellerApplication.find(filter)
      .sort({ createdAt: -1 })
      .skip(skipFor(query))
      .limit(query.limit)
      .populate('userId', 'name email phone image role')
      .lean(),
    SellerApplication.countDocuments(filter),
  ]);
  return { data, pagination: buildPagination(query, total) };
};

const getDocument = async (id: string) => {
  const application = await SellerApplication.findById(id).select('+nidOrDocument');
  if (!application?.nidOrDocument) {
    throw new AppError(404, 'No document was uploaded', ERROR_CODES.NOT_FOUND);
  }
  return application.nidOrDocument;
};

const review = async (id: string, adminId: string, { status, reason }: ReviewApplicationInput) => {
  const userId = await mongoose.connection.transaction(async (session) => {
    const application = await SellerApplication.findOneAndUpdate(
      { _id: id, status: 'pending' },
      {
        $set: {
          status,
          rejectionReason: status === 'rejected' ? reason : null,
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      },
      { session }
    );
    if (!application) {
      throw new AppError(409, 'This application was already reviewed', ERROR_CODES.INVALID_TRANSITION);
    }

    if (status === 'approved') {
      await User.updateOne(
        { _id: application.userId, role: { $ne: USER_ROLES.ADMIN } },
        {
          $set: {
            role: USER_ROLES.SELLER,
            sellerStatus: 'approved',
            businessName: application.businessName,
            businessDescription: application.businessDescription,
          },
        },
        { session }
      );
    } else {
      // Buyers stay buyers. Only an account that registered as a seller becomes "rejected".
      await User.updateOne(
        { _id: application.userId, role: USER_ROLES.SELLER },
        { $set: { sellerStatus: 'rejected' } },
        { session }
      );
    }
    return application.userId;
  });

  await notify(userId, {
    type: 'seller',
    title: status === 'approved' ? 'You can start selling' : 'Seller application rejected',
    message:
      status === 'approved'
        ? 'Your seller application was approved. Post your first listing now.'
        : `Your seller application was rejected: ${reason}. You can apply again.`,
    link: status === 'approved' ? '/dashboard/seller' : '/become-a-seller',
  });
};

export const SellerApplicationService = { apply, getMine, getAll, getDocument, review };
