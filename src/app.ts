import cors from 'cors';
import express, { Application } from 'express';
import helmet from 'helmet';
import { connectDB } from './config/db';
import env from './config/env';
import globalErrorHandler from './middlewares/globalErrorHandler';
import { notFoundHandler } from './middlewares/notFoundHandler';
import { apiLimiter } from './middlewares/rateLimit';
import { requestIdMiddleware } from './middlewares/requestId';
import { PaymentController } from './modules/payment/payment.controller';
import router from './routes';
import { sendResponse } from './utils/sendResponse';

const app: Application = express();

// Vercel puts one proxy in front of the app; needed for the real client IP.
app.set('trust proxy', 1);

app.use(requestIdMiddleware);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    // Browsers may only call this API from our own website.
    origin: env.CLIENT_URL,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    maxAge: 86_400,
  })
);

app.get('/', (_req, res) => {
  sendResponse(res, { message: 'DeshiSwap API is running', data: { version: 'v1' } });
});

// A serverless function can start without a connection, so make sure there is one.
app.use(async (_req, _res, next) => {
  await connectDB();
  next();
});

// Before express.json(): Stripe signs the raw body, so it must arrive untouched.
app.post('/api/v1/payments/stripe/webhook', express.raw({ type: 'application/json' }), PaymentController.stripeWebhook);

app.use(express.json({ limit: '100kb' }));
app.use('/api/v1', apiLimiter, router);

app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
