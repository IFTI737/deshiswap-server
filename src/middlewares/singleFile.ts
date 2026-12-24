import { RequestHandler } from 'express';
import multer from 'multer';
import { ERROR_CODES } from '../constants/errorCodes';
import { AppError } from '../utils/AppError';
import { detectFileType } from '../utils/fileType';

interface FileRules {
  maxMb: number;
  types: string[];
  typeMessage: string;
}

/** Reads one file (form field "file") into memory and checks its size and real type. */
export const singleFile = ({ maxMb, types, typeMessage }: FileRules): RequestHandler => {
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxMb * 1024 * 1024, files: 1 } }).single('file');

  return (req, res, next) => {
    upload(req, res, (error: unknown) => {
      if (error instanceof multer.MulterError) {
        const message = error.code === 'LIMIT_FILE_SIZE' ? `File must be smaller than ${maxMb} MB` : 'Please send one file';
        return next(new AppError(400, message, ERROR_CODES.VALIDATION_ERROR));
      }
      if (error) return next(error);

      const type = req.file ? detectFileType(req.file.buffer) : null;
      if (req.file && (!type || !types.includes(type))) {
        return next(new AppError(400, typeMessage, ERROR_CODES.VALIDATION_ERROR));
      }
      if (req.file && type) req.file.mimetype = type;
      next();
    });
  };
};
