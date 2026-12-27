import { Router } from 'express';
import { AdminCategoryRoutes, CategoryRoutes } from '../modules/category/category.route';
import { ChatRoutes } from '../modules/chat/chat.route';
import { HealthRoutes } from '../modules/health/health.route';
import { AdminListingRoutes, ListingRoutes, SellerListingRoutes } from '../modules/listing/listing.route';
import { NotificationRoutes } from '../modules/notification/notification.route';
import { AdminOrderRoutes, OrderRoutes } from '../modules/order/order.route';
import { AdminPaymentRoutes, PaymentRoutes } from '../modules/payment/payment.route';
import { AdminReviewRoutes, ReviewRoutes } from '../modules/review/review.route';
import { AdminSellerApplicationRoutes, SellerApplicationRoutes } from '../modules/sellerApplication/sellerApplication.route';
import { StatsRoutes } from '../modules/stats/stats.route';
import { UploadRoutes } from '../modules/upload/upload.route';
import { AdminUserRoutes, UserRoutes } from '../modules/user/user.route';

const router = Router();

const moduleRoutes: { path: string; route: Router }[] = [
  { path: '/health', route: HealthRoutes },
  { path: '/users', route: UserRoutes },
  { path: '/categories', route: CategoryRoutes },
  { path: '/listings', route: ListingRoutes },
  { path: '/seller/listings', route: SellerListingRoutes },
  { path: '/seller-applications', route: SellerApplicationRoutes },
  { path: '/orders', route: OrderRoutes },
  { path: '/payments', route: PaymentRoutes },
  { path: '/reviews', route: ReviewRoutes },
  { path: '/notifications', route: NotificationRoutes },
  { path: '/uploads', route: UploadRoutes },
  { path: '/chat', route: ChatRoutes },
  { path: '/stats', route: StatsRoutes },
  { path: '/admin/users', route: AdminUserRoutes },
  { path: '/admin/categories', route: AdminCategoryRoutes },
  { path: '/admin/listings', route: AdminListingRoutes },
  { path: '/admin/seller-applications', route: AdminSellerApplicationRoutes },
  { path: '/admin/orders', route: AdminOrderRoutes },
  { path: '/admin/payments', route: AdminPaymentRoutes },
  { path: '/admin/reviews', route: AdminReviewRoutes },
];

moduleRoutes.forEach(({ path, route }) => router.use(path, route));

export default router;
