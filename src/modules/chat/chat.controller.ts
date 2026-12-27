import { catchAsync } from '../../utils/catchAsync';
import { validBody } from '../../utils/currentUser';
import { sendResponse } from '../../utils/sendResponse';
import { ChatService } from './chat.service';

const sendMessage = catchAsync(async (req, res) => {
  sendResponse(res, { message: 'Answer ready', data: await ChatService.answer(validBody(req)) });
});

export const ChatController = { sendMessage };
