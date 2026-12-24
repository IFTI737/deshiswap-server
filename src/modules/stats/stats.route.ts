import { Router } from 'express';
import { USER_ROLES } from '../../constants/roles';
import { authenticate } from '../../middlewares/authenticate';
import { authorizeRoles, requireApprovedSeller } from '../../middlewares/authorizeRoles';
import { catchAsync } from '../../utils/catchAsync';
import { currentUser } from '../../utils/currentUser';
import { sendResponse } from '../../utils/sendResponse';
import { StatsService } from './stats.service';

const router = Router();
router.use(authenticate);

router.get(
  '/buyer',
  catchAsync(async (req, res) => {
    sendResponse(res, { message: 'Statistics loaded', data: await StatsService.getBuyerStats(currentUser(req).id) });
  })
);

router.get(
  '/seller',
  requireApprovedSeller,
  catchAsync(async (req, res) => {
    sendResponse(res, { message: 'Statistics loaded', data: await StatsService.getSellerStats(currentUser(req).id) });
  })
);

router.get(
  '/admin',
  authorizeRoles(USER_ROLES.ADMIN),
  catchAsync(async (_req, res) => {
    sendResponse(res, { message: 'Statistics loaded', data: await StatsService.getAdminStats() });
  })
);

export const StatsRoutes = router;
