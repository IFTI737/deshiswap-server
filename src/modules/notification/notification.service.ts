import { Types } from 'mongoose';
import { INotification, Notification } from './notification.model';

type NewNotification = Pick<INotification, 'type' | 'title' | 'message' | 'link'>;

/**
 * Saves a notification for one or many users. A failure here is logged and ignored,
 * because the action it reports (an approval, a payment) has already succeeded.
 */
export const notify = async (userIds: Types.ObjectId | string | (Types.ObjectId | string)[], notification: NewNotification) => {
  const ids = Array.isArray(userIds) ? userIds : [userIds];
  if (ids.length === 0) return;

  try {
    await Notification.insertMany(ids.map((userId) => ({ ...notification, userId })));
  } catch (error) {
    console.error('Notification failed:', error instanceof Error ? error.message : error);
  }
};

const getMyNotifications = async (userId: string) => {
  const [items, unread] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).limit(30).lean(),
    Notification.countDocuments({ userId, isRead: false }),
  ]);
  return { items, unread };
};

const markAllRead = (userId: string) => Notification.updateMany({ userId, isRead: false }, { $set: { isRead: true } });

export const NotificationService = { getMyNotifications, markAllRead };
