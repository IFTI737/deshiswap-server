import { Router } from 'express';
import mongoose from 'mongoose';
import { sendResponse } from '../../utils/sendResponse';

const router = Router();

router.get('/', (_req, res) => {
  sendResponse(res, {
    message: 'DeshiSwap API is healthy',
    data: { database: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' },
  });
});

export const HealthRoutes = router;
