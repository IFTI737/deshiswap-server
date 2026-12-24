import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate';
import { catchAsync } from '../../utils/catchAsync';
import { currentUser } from '../../utils/currentUser';
import { sendResponse } from '../../utils/sendResponse';
import { NotificationService } from './notification.service';

const router = Router();
router.use(authenticate);

router.get(
  '/',
  catchAsync(async (req, res) => {
    const data = await NotificationService.getMyNotifications(currentUser(req).id);
    sendResponse(res, { message: 'Notifications loaded', data });
  })
);

router.patch(
  '/',
  catchAsync(async (req, res) => {
    await NotificationService.markAllRead(currentUser(req).id);
    sendResponse(res, { message: 'Notifications marked as read', data: null });
  })
);

export const NotificationRoutes = router;
