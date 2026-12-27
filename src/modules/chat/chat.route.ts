import { Router } from 'express';
import { chatLimiter } from '../../middlewares/rateLimit';
import { validateRequest } from '../../middlewares/validateRequest';
import { zodValidator } from '../../middlewares/validateZod';
import { ChatController } from './chat.controller';
import { chatMessageSchema } from './chat.validation';

const router = Router();

// Open to visitors: the assistant only ever sees public listings.
router.post('/messages', chatLimiter, validateRequest({ body: zodValidator(chatMessageSchema) }), ChatController.sendMessage);

export const ChatRoutes = router;
