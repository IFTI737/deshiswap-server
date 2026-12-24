import { Response } from 'express';

interface ApiResponsePayload<T> {
  statusCode?: number;
  message: string;
  data: T;
}

/** Every successful answer has the same shape: { success, message, data }. */
export const sendResponse = <T>(res: Response, { statusCode = 200, message, data }: ApiResponsePayload<T>): void => {
  res.status(statusCode).json({ success: true, message, data });
};
